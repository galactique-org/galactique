"""Print the five-page customer overview with ReportLab and the app's Inter fonts."""
import io
import struct
import zlib
from pathlib import Path

from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "output/pdf/Galactique-Product-Guide.pdf"
OUTPUT.parent.mkdir(parents=True, exist_ok=True)


def register_font(weight):
    # Reconstitute a TrueType table directory for ReportLab using our bundled WOFF 1 fonts.
    file = ROOT / f"node_modules/@fontsource/inter/files/inter-latin-{weight}-normal.woff"
    blob = file.read_bytes()
    signature, flavor, _, count = struct.unpack_from(">4sIIH", blob)
    assert signature == b"wOFF"
    power = count.bit_length() - 1
    header = struct.pack(">IHHHH", flavor, count, 16 << power, power, 16 * count - (16 << power))
    tables = bytearray()
    for index in range(count):
        tag, offset, size, length, checksum = struct.unpack_from(">4s4I", blob, 44 + index * 20)
        data = blob[offset:offset + size]
        data = zlib.decompress(data) if size != length else data
        assert len(data) == length
        header += struct.pack(">4sIII", tag, checksum, 12 + 16 * count + len(tables), length)
        tables.extend(data + b"\0" * (-length % 4))
    font = f"Inter{weight}"
    pdfmetrics.registerFont(TTFont(font, io.BytesIO(header + tables)))
    return font


REG, MED, BOLD = [register_font(w) for w in (400, 500, 700)]
W, H = 612, 792
LEFT, RIGHT = 44, 568
NAVY, INK, MUTED = "#10264a", "#102340", "#455977"
BLUE, MINT, LINE, WHITE, TINT = "#2955dd", "#8ce6d7", "#d8e0ee", "#ffffff", "#f1f5fc"
canvas = Canvas(str(OUTPUT), pagesize=(W, H), pageCompression=1, invariant=True)
canvas.setTitle("Galactique | What your teams can do today")
canvas.setSubject("Galactique 0.5 and hosted beta | December 16, 2026")
canvas.setAuthor("Galactique")


def box(x, y, width, height, color, radius=0):
    canvas.setFillColor(HexColor(color))
    canvas.roundRect(x, H-y-height, width, height, radius, fill=1, stroke=0)


def line(x, y, text, font=REG, size=11, color=INK, right=False):
    canvas.setFillColor(HexColor(color))
    canvas.setFont(font, size)
    if not right:
        assert x + pdfmetrics.stringWidth(text, font, size) <= RIGHT + 2, text
    (canvas.drawRightString if right else canvas.drawString)(x, H-y, text)


def para(x, y, width, text, size=11, leading=16, color=MUTED, font=REG, until=740):
    current = ""
    for word in text.split():
        candidate = (current + " " + word).strip()
        if pdfmetrics.stringWidth(candidate, font, size) > width:
            line(x, y, current, font, size, color)
            current = word
            y += leading
        else:
            current = candidate
    assert y <= until, (text, y, until)
    line(x, y, current, font, size, color)
    return y


def brand(dark=False):
    for color, points in [
        ("#97baff" if dark else "#345cf6", [(2,12),(16,3.5),(30,12),(23,16.3),(16,12),(9,16.3)]),
        ("#97baff" if dark else "#345cf6", [(2,19.7),(9,15.4),(16,19.7),(23,15.4),(30,19.7),(16,28.4)]),
        (WHITE if dark else "#83abff", [(9,15.4),(16,11.1),(23,15.4),(16,19.7)]),
    ]:
        path = canvas.beginPath()
        for i, (x, y) in enumerate(points):
            (path.lineTo if i else path.moveTo)(LEFT-1 + .89*x, H-25-.89*y)
        path.close()
        canvas.setFillColor(HexColor(color))
        canvas.drawPath(path, stroke=0, fill=1)
    line(78, 44, "Galactique", BOLD, 14, WHITE if dark else INK)


def page(n, title, label, dark=False):
    canvas.bookmarkPage(str(n))
    canvas.addOutlineEntry(title, str(n))
    if dark:
        box(0, 0, W, 423, NAVY)
    brand(dark)
    line(RIGHT, 42, label.upper(), BOLD, 9, MINT if dark else BLUE, True)
    box(LEFT, 61, 524, .7, "#354c6e" if dark else LINE)
    box(LEFT, 749, 524, .7, LINE)
    line(LEFT, 769, "PRODUCT GUIDE     /     DECEMBER 16, 2026", MED, 8.5, MUTED)
    line(RIGHT, 769, f"{n:02}     /     05", BOLD, 9, BLUE, True)


def screen(file, y, width):
    image = ImageReader(str(ROOT / "docs" / file))
    w, h = image.getSize()
    height = width * h / w
    x = (W - width) / 2
    box(x-6, y-6, width+12, height+12, LINE, 9)
    box(x-5, y-5, width+10, height+10, WHITE, 8)
    canvas.drawImage(image, x, H-y-height, width, height, mask="auto")
    return y + height


def example(n, title, topic, intro, image, stats, stories, caption):
    page(n, title, topic)
    line(LEFT, 106, title, BOLD, 28)
    para(LEFT, 134, 520, intro, 12, 17, until=153)
    bottom = screen(image, 181, 454)
    assert bottom < 489
    box(LEFT, 509, 524, 67, TINT, 9)
    for i, (amount, what) in enumerate(stats):
        x = LEFT+15+174*i
        if i:
            box(x-15, 521, 1, 43, LINE)
        line(x, 539, amount, BOLD, 20, BLUE)
        line(x, 558, what, MED, 9.5, MUTED)
    for i, (heading, text) in enumerate(stories):
        x = [LEFT, 320][i]
        line(x, 609, heading, BOLD, 13)
        para(x, 629, 246, text, 10.4, 14.6, until=689)
    box(LEFT, 704, 3, 27, BLUE)
    para(55, 714, 510, caption, 9.6, 13, MUTED, MED, until=731)
    canvas.showPage()


page(1, "What your teams can do today", "Product overview     /     0.5 + hosted beta", True)
line(LEFT, 111, "Who needs to act next?", BOLD, 37, WHITE)
para(LEFT, 143, 510, "Galactique is an open-source platform for service requests and approvals. Ask Agent what needs attention and review each proposed change before it takes effect.",
     13, 19, "#dde8ff", until=183)
bottom = screen("agent.png", 213, 462)
assert bottom < 550
line(LEFT, 589, "Where to start", BOLD, 19)
for x, heading, text in [
    (LEFT, "0.5 release", "Request equipment, resolve incidents, publish a workflow or review a purchase. Access depends on your role and workspace."),
    (320, "New in beta", "Open the Company workspace, People & leave, Sales pipeline or General ledger. Use separate accounts for independent decisions."),
]:
    line(x, 615, heading, BOLD, 12, BLUE)
    para(x, 635, 246, text, 10.5, 14.2, until=682)
box(LEFT, 699, 524, 35, TINT, 7)
line(56, 721, "Coming to galactique.org. Use fictional records only in the beta.", MED, 10, INK)
canvas.linkURL("https://galactique.org/", (LEFT, H-734, RIGHT, H-699), relative=0)
canvas.showPage()

example(2, "One outage, two customers", "0.5 release     /     Service response",
        "Two customers report trouble signing in. Support can coordinate one investigation while each account follows its own case.",
        "response.png",
        [("90.2 min", "Recorded downtime"), ("43.2 min", "Allowed in the window"), ("47 min", "Over the target")],
        [("Find the responder", "Ask Agent to check service health. Compare recorded interruptions with the downtime target. Overlapping minutes count once. Assign an open incident to the person on call or the escalation contact."),
         ("Choose what to share", "Link the affected cases to one problem. Review the recipients and write a public update. Each customer sees their own case. The team keeps its investigation notes and the other account’s case number private.")],
        "The figures come from the 30-day example above. Availability uses logged outages. On-call assignment depends on entered shifts and does not page a responder.")

example(3, "A new owner for the same deal", "New in beta     /     People and sales",
        "Jordan changes teams. Two managers review the move. What happens to Jordan’s open opportunity, and what should the sales forecast show?",
        "product/forecast.png",
        [("$48,500", "Opportunity value"), ("60%", "Probability of winning"), ("$29,100", "Weighted pipeline")],
        [("Before the move", "The outgoing and incoming managers each approve the transfer. An administrator checks open tasks and deals again. If a record has changed, the transfer stops for a fresh review."),
         ("After the move", "June takes over the sale. Compare the new forecast with the saved snapshot. Credit for the open deal moves once and team pipeline stays flat. Jordan’s new manager receives the pending leave decision.")],
        "The sample accounts are in the portable demo. The beta uses your own team and records. Each deal has one owner. Directory access changes remain a separate step.")

example(4, "Which kits used that lot?", "New in beta     /     Manufacturing",
        "An order for five kits is short two clips. Ada receives four more and records a production run. Later, the team learns that the first lot needs inspection.",
        "product/production.png",
        [("12 clips", "Available after receipt"), ("5 kits", "Finished, plus one scrap"), ("0 kits", "Available after quarantine")],
        [("Receive the missing parts", "Ada previews a receipt in Agent or uses the material form. Each unit needs two clips and a carton. The run consumes six cartons and twelve clips, starting with the oldest lot."),
         ("Trace the affected output", "Alex looks up the first clip lot and records the reason for quarantine. All five finished kits share that lot. The order keeps the counts and source lots so the team can follow up.")],
        "The portable demo includes the DOCK-1 sample. On the beta, open Company workspace and create a fictional order. Each order tracks its own lots and one level of components.")

page(5, "Where else can teams start?", "Evaluation guide     /     Product coverage")
line(LEFT, 106, "Where else can teams start?", BOLD, 28)
para(LEFT, 134, 519, "Choose one decision a team makes often. Follow it through a correction or a handoff, then check the result from each person’s account.", 12, 17, until=153)
items = [
    ("0.5", "Employee and field service", "Order a laptop, transfer a task for approval or book a site visit. A technician can hold one unsent update while the tab stays open."),
    ("0.5", "Planning, risk and legal", "Compare funding options, open an issue after a failed control or route an agreement for review. Signing status is recorded manually."),
    ("0.5", "Apps and Agent", "Draft a playbook, test the first steps and publish a version. Choose built-in commands or billable OpenAI requests on the beta."),
    ("MANAGED 0.5", "Identity and decisions", "Change a user’s duties, inspect access or route a supported approval to an independent reviewer. These checks depend on workspace configuration."),
    ("NEW IN BETA", "Hiring and pay", "Turn an accepted offer into an assignment and onboarding tasks. Review time corrections and compare fictional pay results. No statutory payroll or bank transfer runs."),
    ("NEW IN BETA", "Purchasing and billing", "Match partial receipts to supplier invoices. For customer billing, apply a $300 prepayment for three months. After month one, $100 is earned and $200 stays deferred."),
    ("NEW IN BETA", "Programs and collaboration", "Review grant spending, promote a waiting applicant or change a coordinator with consent. Import mail and channel archives to check who can read them."),
]
for i, (mode, title, body) in enumerate(items):
    y = 177 + 61*i
    box(LEFT, y, 524, .7, LINE)
    color = {"0.5": BLUE, "NEW IN BETA": "#934a00", "MANAGED 0.5":"#066955"}[mode]
    line(LEFT, y+20, mode, BOLD, 8.6, color)
    para(LEFT, y+37, 151, title, 11.2, 13.5, INK, BOLD, until=y+53)
    para(208, y+19, 360, body, 10.2, 13.8, until=y+49)
box(LEFT, 609, 524, 124, NAVY, 10)
line(60, 634, "Before moving real work", BOLD, 15, WHITE)
para(60, 656, 491, "In the hosted beta, rehearse an incident import or map a CSV of up to 100 starting records. Check a retry, a restricted view and a correction. Live synchronization and production cutover still need validation.", 10.4, 14.3, "#dae6fc", until=687)
para(60, 708, 491, "All 85 tracked enterprise outcomes have partial coverage. None has passed a customer review to retire an existing system.", 10.2, 13, MINT, MED, until=724)
canvas.showPage()
canvas.save()
print(OUTPUT)
