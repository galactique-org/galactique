# Mail · T10

Open **Mail** from the main navigation to use a personal mailbox. The connected account holds the messages, read status, stars and folders. You can use a company-operated mail server without a Google or Microsoft account. [Team space → Mail & calendar](enterprise/TEAM.md) is a separate shared inbox for internal work.

![Practice inbox with dispatch notes, an attachment and reply controls](enterprise/personal-mail.png)

## Try it in a practice company

Start as admin in the [demo](../README.md) or open a practice company in the portable app. Choose **Mail**. Check for **Practice mailbox** and **No external delivery**. Use only fictional content and files. Practice mail stays in the tab and resets on reload, even in the portable app.

1. Open **Morning dispatch notes** in Inbox. Check that the unread dot disappears. Look for **Checklist.txt** and the reply controls. On a phone, **Back to mail** returns to the list.
2. Choose **Star message** and **Archive message**. Open **Archive**, reopen the message and check the star. Choose **Move to Inbox**, then **Inbox**.
3. Type “dispatch notes” in **Search Inbox** and press Enter. Open the result and choose **Reply**. Check the address and subject. Write “Meet at 11.” Choose **Minimize draft** and **Resume draft**. The text should still be there.
4. Choose **Attach files** and add a small fictional text file. Choose **Simulate send**. Open the new entry in **Sent** and check the text and filename. Nobody receives it. To start over, reload.

## Work in a connected account

Sign in to a configured dedicated installation as an internal user with your own browser session. If **Mail** is missing, exit impersonation and check with the installation administrator. Guests, external users, bearer tokens, identity gateway deployments and the hosted beta cannot connect personal accounts.

Choose **Mail**. For **Company mail server**, enter the full mailbox address and a mail app password, then choose **Connect mailbox**. For **Connect Gmail** or **Connect Microsoft 365**, select your account and review the provider's consent prompt. If you cancel or wait over ten minutes, return to Mail and start again. Verify the address above the inbox before composing. Workspace sign-in and authorization for a mailbox are separate.

Opening mail marks it read. Search applies to the current folder. Results and indexing depend on the server. Use the arrows for older and newer pages and **Refresh mail** after changes elsewhere. **Forward text** copies message text. Reattach any wanted files yourself. **Compose** opens a plain-text message. Enter addresses separated by commas, a subject and a message. **Send** submits real mail. Use only controlled test accounts during setup.

- Check **Sent** and delivery to a controlled recipient before relying on the connection. Server acceptance alone cannot prove delivery. If submission times out, check Sent, the recipient and server logs before retrying. A warning about filing the Sent copy can mean submission already succeeded. Avoid sending a second copy. If some addresses were rejected, confirm which ones failed before trying those again.
- On a failed login, check the domain, mailbox credentials, consent and both server endpoints. If a folder changes or a message moves, refresh. Reopen Mail after a session change. Reconnect after a server restart. **Disconnect** closes this session's link and discards any unfinished draft. Revoke provider consent or the app password separately if needed.
- One mailbox per browser session, one in-memory draft while in Mail, 20 messages per page. Navigating away or reloading discards drafts. Up to 30 recipients across To and Cc, 300 subject characters, 50,000 body characters and five files totaling 1.5 MB per send. Opening a message is limited to 10 MB including MIME encoding. The reader extracts text from HTML and does not load remote images. Treat downloaded files as untrusted.

## Install on a dedicated workspace

The installation administrator starts with the [self-hosting guide](DEPLOYMENT.md#first-installation) and a dedicated HTTPS workspace with direct browser sign-in. For a workspace without an AI subscription, use the documented `--local-only` setup option. Galactique's directory controls workspace access. The mail service controls its accounts and addresses. Mail is disabled by default. Enable only the providers the company approves.

For an independent installation, provision a test mailbox on your own IMAP and SMTP service. In the protected configuration directory, create a private file named `mail.json` with your server names in place of these examples.

```json
{
  "standard": {
    "domain": "example.org",
    "imapHost": "imap.example.org",
    "imapPort": 993,
    "smtpHost": "smtp.example.org",
    "smtpPort": 465,
    "sent": "Sent",
    "archive": "Archive",
    "saveSent": true
  }
}
```

Both services must accept the same full address and app password. Only addresses in the configured domain can use this connection. Use trusted server certificates and TLS 1.2 or later. IMAP uses implicit TLS. SMTP uses mandatory STARTTLS on 587 and implicit TLS on other ports. Both logins are checked at connection time. Set the exact names of two existing, writable folders distinct from INBOX. Archive and restore require IMAP MOVE. Set `saveSent` to false if the submission server already files a copy.

Mount the file read-only as `/run/secrets/mail` for the application alone. Save this Compose override as `mail.yaml` in the same protected `GALACTIQUE_HOME` directory as `mail.json`. Keep the override under the host administrator's control. Use the same permissions as for the other mounted secrets for `mail.json`. The `deploy/galactique` wrapper includes the override automatically when present.

```yaml
services:
  app:
    secrets:
      - mail
secrets:
  mail:
    file: "${GALACTIQUE_HOME:?}/mail.json"
```

Run the usual `deploy/galactique up` procedure, sign in and check for **Mail → Company mail server**. If startup fails, check the file permissions, JSON keys and deployment mode. To disable Mail, move the override out of the configuration directory and recreate the app. Keep the files out of source, browser configuration, terminal arguments and logs. Suppress query strings on the OAuth callback paths and avoid logging request bodies. Protect the host and its backups.

### Optional cloud access during migration

Add either or both objects at the top level of the same private JSON file. You may omit `standard` if you only need cloud access. Use a confidential web application for each provider. Register the exact redirect URI using your workspace's HTTPS origin.

| Object | Private configuration fields | Redirect path | Delegated access |
| --- | --- | --- | --- |
| `microsoft` | `tenant` as the organization's tenant UUID, `clientId`, `clientSecret` | `/mail-return/microsoft` | `offline_access User.Read Mail.ReadWrite Mail.Send` |
| `google` | `clientId`, `clientSecret` | `/mail-return/google` | Enable Gmail API and request `https://www.googleapis.com/auth/gmail.modify` |

Review provider consent, account restrictions and any required verification before rollout. Microsoft access uses the configured tenant. Restrict eligible Google accounts in the provider's application settings. Gmail Archive shows messages outside Inbox, Sent and Drafts. Each user authorizes one account. These connections leave the mailbox at its provider.

The server holds user mail credentials and tokens in process memory. Sign-out, disconnect, expiry or a restart ends the link. Revoked workspace access blocks new requests. If access is revoked remotely, credentials may stay in memory until expiry. Clear open tabs and revoke mail access at the provider when offboarding. Messages are fetched on demand and excluded from the workspace database, team exports and agents. Files a user downloads remain on their device.

## Connection and mail commands

Use same-origin JSON POST requests to `/api/mail` with an authenticated internal browser session. The [request schema](../server/mail.ts) and [mail command types](../shared/mail.ts) define all fields. The public demo and portable app run the practice exercise locally.

| Action | Fields and result |
| --- | --- |
| `status` | Returns enabled providers, optional domain and the current account with its connection ID. |
| `connect` | Takes `address` and `password` for the configured company server. Returns the account on success. |
| `authorize`, `finish` | Authorize takes `provider` and returns a sign-in URL. The callback completes the exchange with the provider, one-time code and session-bound state. |
| `mail` | Takes `connection` and `command`. List a folder with a query and optional cursor, open a message by folder and ID, change a read, flagged or archived value, or send a draft and unique receipt UUID. Files use names and base64 data. |
| `disconnect` | Takes `connection` and drops the session's link. |

Duplicate send receipts are rejected within a connection. Reconnect after 250 send attempts. Limits apply to login and send requests. Wait before retrying a rate-limited operation. Never automatically retry a submission with unknown status.

## Before retiring another service

Pilot a company-controlled domain with two test accounts. Check incoming and outgoing delivery, replies, attachments, message flags, Sent filing, folder moves, bounces, account revocation and recovery from backup. Reconcile migrated messages and aliases against the old service and test a rollback before changing domain routing or canceling a subscription.

The client does not provision or migrate mailboxes, operate a mail transfer service, manage domain records, filter spam, handle bounces or synchronize external calendars. Budget for server operations, security updates, storage and delivery reputation. [Local tests](enterprise/CHECKS.md#personal-mail-checks) exercise protocol fixtures and simulated cloud responses. The [T10 acceptance check](enterprise/WORKFLOWS.md#t10--work-in-a-personal-mailbox) remains open for real deployments.
