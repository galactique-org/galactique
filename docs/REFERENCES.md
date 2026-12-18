# Workflow research

The product map comes from ServiceNow's [product directory](https://www.servicenow.com/products-by-category.html), [Brazil release page](https://www.servicenow.com/platform/latest-release.html) and [release index](https://www.servicenow.com/docs/r/release-notes). [The index snapshot](brazil.json) contains local row IDs, feature labels and reference links. It excludes upgrade instructions, release summaries and standalone date or patch headings. The [coverage ledger](COVERAGE.md) describes exactly what this implementation attempts.

The [0.5 workflow guide](WORKFLOWS.md) links the sources used for support chat, service operations, planning, access reviews and agent administration. Specific ServiceNow Otto release pages for cloud costs and hardware assets were inaccessible during this pass. Their cross-references describe only analogous local agent reports grounded in the available product guides.

The individual workflow guides below informed design. Some guides were indexed under earlier releases, including Australia. ServiceNow can update the version served by its unversioned links. These are reference points for an independent implementation. They cannot establish exhaustive behavioral equivalence.

| Topic | Official reference | Local interpretation |
| --- | --- | --- |
| Shared records | [Task table](https://www.servicenow.com/docs/r/platform-administration/table-administration-and-data-management/c_TaskTable.html) | A single task contract plus a versioned document and typed per-table fields |
| Automation | [Flow triggers and actions](https://www.servicenow.com/docs/r/build-workflows/workflow-studio/exploring-flows.html) | Four triggers, exact matches and ordered operations |
| Incident resolution | [Incident lifecycle](https://www.servicenow.com/docs/r/it-service-management/incident-management/c_IncidentManagementStateModel.html) and [resolution](https://www.servicenow.com/docs/r/it-service-management/incident-management/resolve-and-close-an-incident.html) | Hold reasons, resolution notes, reopening and closure |
| Change management | [Change model states](https://www.servicenow.com/docs/r/it-service-management/change-management/normal-standard-emergency-states.html) | Three paths with a scheduled window and approval for normal and emergency changes |
| Service levels | [SLA transitions](https://www.servicenow.com/docs/r/it-service-management/service-level-management/r_SLATransitions.html) | Elapsed deadlines, pauses and scheduled breach checks |
| Fulfillment | [Service catalog](https://www.servicenow.com/docs/r/servicenow-platform/service-catalog/request-fulfillment.html) and [catalog task](https://www.servicenow.com/docs/r/it-service-management/procurement/t_ViewAndEditACatalogTask.html) | Order, approval, task creation and completion rollup |
| Knowledge | [Article states](https://www.servicenow.com/docs/r/servicenow-platform/knowledge-management/knowledge-article-states.html) | Draft, reviewed, published and retired articles |
| Configuration | [Identification API](https://www.servicenow.com/docs/r/api-reference/rest-apis/c_IdentifyReconcileAPI.html) and [reconciliation rules](https://www.servicenow.com/docs/r/servicenow-platform/configuration-management-database-cmdb/create-reconciliation-rule.html) | Serial matching, source priorities and freshness per attribute |
| Event management | [Event identifiers](https://www.servicenow.com/docs/r/it-operations-management/event-management/c_EMEventIdentifier.html) | Repeated observations share one open alert per source and message key |
| People | [Employee lifecycle events](https://www.servicenow.com/docs/r/employee-service-management/lifecycle-events/hr-lifecycle-event-configuration.html) | Starting a journey generates three tasks |
| Field work | [Work orders](https://www.servicenow.com/docs/r/field-service-management/work-order-management/work-order-states.html) and [task stages](https://www.servicenow.com/docs/r/field-service-management/work-order-management/work-order-task-states.html) | Dispatch validation and dated visits |
| Commercial operations | [Order capture](https://www.servicenow.com/docs/r/order-management/sales-and-order-management/order-capture-methods-som.html) and [opportunity sync](https://www.servicenow.com/docs/r/order-management/synchronise_quote_and_opportunity.html) | A linked opportunity closes on quote acceptance and can feed a sales order |
| Procurement | [Invoice exceptions](https://www.servicenow.com/docs/r/source-to-pay-operations/accounts-payable-operations/work-with-invoice-exceptions.html) | Receipt, supplier and amount checks plus duplicate-payment detection |

The synthetic data, UI, code, sample articles, fields, time limits and simplified approval rules are project choices. No customer instance, credentials, proprietary code or ServiceNow assets are required.

## Guided workflows and scope decisions

The [asset audit workflow](https://www.servicenow.com/docs/r/it-asset-management/asset-audits/exploring-asset-audit-response.html) informed requests for evidence and review of discrepancies. The [service test guide](https://www.servicenow.com/docs/r/telecom-media-technology/stm-landing-page.html) informed scheduling and evaluation of measured outcomes. [ReleaseOps](https://www.servicenow.com/docs/r/application-development/releaseops/configuring-releaseops.html) informed the distinction between environments, review and promotion evidence. The local guides operate on entered data.

[Learning Posts](https://www.servicenow.com/docs/r/xanadu/employee-service-management/hr-service-delivery/learning-post-app.html) and [sales agreements](https://www.servicenow.com/docs/r/order-management/sales-agreement-mgmt.html) informed the internal learning and negotiated pricing examples. See the [business scope table](COVERAGE.md#business-scope) for limits and acceptance targets.

The [Lux development ecosystem](https://www.servicenow.com/community/lux-blogs/lux-center-of-excellence/ba-p/3615803) and [ServiceNow Impact subscription](https://www.servicenow.com/legal/servicenow-impact.html) are vendor-specific offerings. Galactique keeps application design, partner transactions and customer adoption in scope independently of those offerings.
