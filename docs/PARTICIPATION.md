# Who does what in Galactique 0.5

In the [offline demo](../Galactique.html), click the profile at the top right and search for a name or team. Use these examples with synthetic data. A deployed customer has its own directory, starts empty and has no persona switcher.

See [support, operations, portfolio and agent studio](WORKFLOWS.md) for additional roles and the permissions each workflow requires.

## Try a handoff

| Start here | Continue as | What to check |
| --- | --- | --- |
| **Cameron Blake** opens a case or replies to the invitation case. | **Nina Park** opens Customer support. | A reply moves waiting work back to Open. Agents can propose a public solution. Cameron can accept it or explain what remains. Internal work notes stay inside. |
| **Avery Stone** reviews cases for Northwind Labs. | **Jules Rivera** opens Personal support. | Avery sees colleagues’ cases at Northwind. Jules sees only personal cases. Neither sees Cameron’s quote. |
| **Cameron Blake** opens Quotes and reviews the renewal. | **Jordan Cole** opens Accepted in Sales operations and creates an order from the quote. | Only the named buyer can accept a released quote. An order inherits the buyer, account, product, quantity and discounted amount. Cameron can track the order. |
| **Grace Lee** finds a received purchase under Ready to invoice and supplies an invoice reference. | **Sasha Ford** opens Accounts payable and starts matching. | The amount comes from the received order. A separate reviewer must decide in customer mode. A payment state records a workflow event only. |
| **Grace Lee** requests a contact email change. | **Robin Diaz** opens Purchasing → Profile changes and reviews the request. | My company changes after approval. Two requests against the same company version cannot overwrite each other. |
| **Harper Mills** opens a pending visit, assigns **Kai Martin** and advances it to Assigned. | **Kai Martin** opens My field visits and selects Ask agent. | Review the travel proposal and apply it. Record arrival, hours, parts and a completion note. A technician can only see visits assigned to them in an eligible stage. |
| **Morgan Lee** orders a laptop for **Sam Taylor**. | **Sam Taylor** opens My requests. | The recipient follows the request through each item and task. Morgan can track this submission while the delegation remains valid. It gives no access to Sam’s other requests. |
| **Morgan Lee** asks People Ops about Sam. | **Taylor Singh** opens the HR case, then switches to Workplace services and personal Help center. | Morgan receives communications. Sam is the subject and gains no access through that association. Taylor’s duties coexist under one sign-in. |

[Customer view](customer.png) · [Supplier view](supplier.png) · [Mobile field view](field.png) · [HR view](people.png)

## Authority in a customer installation

The server loads the signed-in principal for each request. [Directory setup](DEPLOYMENT.md#product-duties-and-external-participants) accepts named duties and narrower model grants. They add together. A raw model grant can widen access beyond a specialty like technician. Private models still require the correct team. Administrators retain broad authority. Use the least access that supports each job.

* Internal staff can also request services. Representation names the recipient and explicitly lists the services the delegate may request. The server keeps the person who opened a request separate from its recipient. For a room booking, the occupant checks in or releases the space. An incident caller can confirm a fix or reopen it with a reason.
* A contact is bound to an active account. Account support administrators can also respond on the account’s cases. Purchasing is a separate grant and requires a matching recipient and account. Consumers have no organization. A supplier representative belongs to one active supplier. Supplier colleagues share the company’s released orders, invoices and profile requests.
* Approval counts and queues reflect allowed models. The managed server excludes the requester, opener and recorded contributors from independent decisions. The offline and local sample modes allow self-approval for demonstrations. Their user switcher is unsuitable for shared access.
* The [same access paths](../shared/participation.ts) constrain individual records and database queries. Public fields, notes, search and linked records have separate read checks. The agent uses those routes. A proposal previews the authorized effects and applies only after confirmation. Approval, quote decisions, solution acceptance, cancellation, invoice submission and reservation release require a direct user action.
* Local commands include “Show my visits”, “Show my quotes”, “Show my company profile” and “Show profile changes”. In a record, choose Ask agent for current suggestions. Use the real ID in commands such as “Reply to CS1007801 saying The domain is example.org”. The [API guide](API.md#product-participants) lists inputs and outcomes.

## Scope and verification

The [participant tests](../tests/participants.test.ts) exercise the managed service through a restricted database role. [Browser tests](../tests/product-browser.ts) drive the portable handoffs and responsive navigation. [HTTP tests](../tests/customer.test.ts) check session revocation and identity changes.

The current model handles a single external organization per identity. It does not yet cover partner hierarchies, mixed external and internal identities, automatic HR organizational relationships, employee relations investigations, dispatch optimization, inventory reconciliation for parts, multiple currencies, partial invoices, actual payments, electronic signatures or a complete supplier onboarding process. The staff directory shown in the picker is limited to 500 managed entries. Agent responses still need provider evaluation. See [verification and open work](STATUS.md).

## Workflow references

These ServiceNow guides informed the participant distinctions. The local data model, workflows and permissions are independent design choices.

* [Customer service roles](https://www.servicenow.com/docs/r/roles-by-product/roles_customerservicemanagement.html) informed the distinction between individual consumers, business contacts, account support and internal agents.
* [Creating HR cases](https://www.servicenow.com/docs/r/employee-service-management/hr-service-delivery/create-ur-hr-case.html) and [employee relations](https://www.servicenow.com/docs/r/employee-service-management/hr-service-delivery/hr-er-using.html) informed the distinction between an inquirer and an employee discussed in a case.
* [Delegated catalog requests](https://www.servicenow.com/docs/r/servicenow-platform/service-catalog/delegated-request-exp.html) and [workplace reservations](https://www.servicenow.com/docs/r/employee-service-management/safe-workplace/managing-workplace-reservations.html) informed recipient-specific actions.
* [Field service roles](https://www.servicenow.com/docs/r/field-service-management/r_UserRoleInstallWFieldSrvMgmnt.html) informed the handoff from dispatch to an assigned field technician.
* [Supplier collaboration](https://www.servicenow.com/docs/r/source-to-pay-operations/accounts-payable-operations/using-supplier-collaboration-portal.html), [invoice submission](https://www.servicenow.com/docs/r/source-to-pay-operations/accounts-payable-operations/submit-new-invoice.html) and [company profile changes](https://www.servicenow.com/docs/r/source-to-pay-operations/supplier-lifecycle-operations/update-supp-profile.html) informed distinct supplier, purchasing and payables workflows.
* [Quote approval](https://www.servicenow.com/docs/r/order-management/review-and-approve-quote.html) informed the internal review stage. The local purchasing grant and named-buyer decision follow it.
