import type { Letter, MailAccount, MailRow, Operation, MailFolder } from '../shared/mail'
type Sample = Letter & MailRow & { folder: MailFolder }
const practice = new Map<string, Sample[]>()

// The public and portable editions never request external credentials or contact a provider.
export function sampleMail(name: string) {
  const account: MailAccount = { address: 'dispatch@example.org', provider: 'sample', connection: name }
  if (!practice.has(name)) {
    const today = Date.now()
    const rows: Sample[] = [
      [
        'Ada Young',
        'Morning dispatch notes',
        'The first truck arrives at the south entrance at 9. Can you confirm the pickup window for the second truck?\n\nI’ve attached the checklist for the morning shift.\n\nThanks,\nAda',
      ],
      [
        'Kai Martin',
        'Photos from the loading bay',
        'The new lane markings are in place. We can open the second lane on Monday.',
      ],
      [
        'Mina Lee',
        'Revised freight estimate',
        'The revised estimate includes weekend coverage. Please use it in the planning sheet.',
      ],
      [
        'Noah Brooks',
        'Friday staffing',
        'I can cover the front desk until noon. Can someone take the next shift?',
      ],
      [
        'Riley Chen',
        'Packing list approved',
        'The shipment includes 18 kits, 3 spare labels and a return envelope.',
      ],
      [
        'Elena Ortiz',
        'Quarterly planning',
        'Please send your capacity numbers ahead of our planning meeting.',
      ],
      ['Kai Martin', 'Updated dock hours', 'Hours for Dock 4 have been extended to 16:00.'],
    ].map(([sender, subject, text], i) => {
      const email = sender.split(' ')[0].toLowerCase() + '@example.org'
      return {
        id: String(i + 1),
        from: sender + ' <' + email + '>',
        to: account.address,
        cc: '',
        replyTo: email,
        subject,
        text,
        snippet: text.slice(0, 96),
        when: today - [3, 21, 82, 156, 1450, 2000, 3300][i] * 60000,
        read: i > 1,
        flagged: i === 2,
        attached: !i,
        folder: i === 6 ? 'Archive' : 'Inbox',
        files: i
          ? []
          : [
              {
                name: 'Checklist.txt',
                data: btoa('Collect manifest. Check labels. Confirm access hours.'),
              },
            ],
      }
    })
    practice.set(name, rows)
  }
  const items = practice.get(name)!
  return {
    account,
    async run(cmd: Operation) {
      if (cmd.action === 'list') {
        const q = cmd.query.toLowerCase()
        return {
          rows: items
            .filter(
              (r) =>
                r.folder === cmd.folder &&
                [r.from, r.to, r.subject, r.text].join(' ').toLowerCase().includes(q),
            )
            .map((r) => ({ ...r })),
        }
      }
      if (cmd.action === 'send') {
        const d = cmd.draft
        items.unshift({
          ...d,
          folder: 'Sent',
          id: crypto.randomUUID(),
          replyTo: account.address,
          from: account.address,
          when: Date.now(),
          read: true,
          flagged: false,
          attached: !!d.files.length,
          snippet: d.text.slice(0, 96),
        })
        return {}
      }
      const item = items.find((r) => r.id === cmd.id)
      if (!item) throw Error('Message unavailable.')
      if (cmd.action === 'open') return { ...item }
      if (cmd.field === 'archived') item.folder = cmd.value ? 'Archive' : 'Inbox'
      else item[cmd.field] = cmd.value
      return {}
    },
  }
}
