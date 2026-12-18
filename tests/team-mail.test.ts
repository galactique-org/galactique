import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mailCopy, readMail } from '../shared/team-mail.ts'
test('Plain email copies fold Unicode safely and repeated mail ignores envelope changes', async () => {
  const title = 'Réunion équipe 📅 '.repeat(8).trim()
  const text = 'Review the queue\n请确认 🎈'
  const file = mailCopy(title, text)
  const result = await readMail(file)
  assert.ok(file.split('\r\n').every((s) => s.length <= 78))
  assert.equal(result.title, title)
  assert.equal(result.text, text)
  assert.deepEqual(await readMail('To: sample@example.invalid\r\n' + file), result)
  assert.equal(
    (
      await readMail(
        'Subject: =?UTF-8?Q?Team_=C3=A9?=\nContent-Transfer-Encoding: quoted-printable\n\n=E2=9C=93',
      )
    ).text,
    '✓',
  )
})
test('Reject unsupported mail without guessing how to interpret the original', async () => {
  for (const header of [
    'Content-Type: multipart/mixed',
    'Content-Type: text/html',
    'Content-Disposition: attachment',
    'Content-Transfer-Encoding: unknown',
    'Subject: Duplicate',
    'Content-Type: text/plain; charset=iso-8859-1',
  ]) {
    await assert.rejects(readMail('Subject: Test\n' + header + '\n\nHello'))
  }
  await assert.rejects(readMail('Subject: =?UTF-8?Q?Hi=0ATo:_test?=\n\nText'))
  await assert.rejects(readMail('Subject: Example\n\n' + 'a'.repeat(8001)))
})
