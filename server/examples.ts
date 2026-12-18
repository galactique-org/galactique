import { guideExamples } from './guide-examples.ts'
import { day } from '../shared/model.ts'
import type { Item } from '../shared/model.ts'

// Synthetic examples use table keys as references. Resolve them to IDs once their targets exist.
export function samples(now: number) {
  const date = (offset: number) => new Date(now + offset * day).toISOString().slice(0, 10)
  const window = (offset: number) => ({ Start: date(offset) + 'T11:00', End: date(offset) + 'T12:30' })
  const entries: [string, string, Item['fields']][] = [
    [
      'release',
      'Payments API • winter release',
      { Version: '4.2', ...window(3), 'Release notes': 'Improve reconciliation and retry handling.' },
    ],
    [
      'walkup',
      'Set up guest network access',
      {
        Location: 'London • reception',
        Appointment: date(1) + 'T11:30',
        Issue: 'Connect a loaner laptop.',
      },
    ],
    [
      'certificate',
      'api.northwind.example',
      {
        Issuer: 'Internal CA',
        Host: 'api.northwind.example',
        Expires: date(24),
        'Configuration item': '@ci',
      },
    ],
    [
      'monitor',
      'Checkout latency',
      {
        Target: 'https://checkout.example.org',
        'Check interval (min)': '15',
        'Threshold (ms)': '450',
        'Configuration item': '@ci',
      },
    ],
    [
      'outage',
      'Order synchronization delays',
      { Service: '@service', Start: date(-1) + 'T13:00', Cause: 'Investigating delayed messages.' },
    ],
    [
      'cloud',
      'Analytics compute budget',
      {
        Provider: 'Cloud North',
        Account: 'BI Team',
        Budget: '48000',
        Spend: '34310',
        Period: date(-14),
      },
    ],
    ['rotation', 'West coast primary responder', window(1)],
    [
      'equipment',
      'Air handler 04',
      { Model: 'AH-450', Site: 'Fulfillment Center 3', 'Service date': date(9), Cost: '28500' },
    ],
    [
      'stock',
      'Seattle peripheral stock',
      { Location: 'Floor 4', Product: 'USB-C dock', 'On hand': '4', 'Reorder point': '8' },
    ],
    [
      'success',
      'Northwind adoption plan',
      {
        Account: '@account',
        Health: 'Green',
        Renewal: date(78),
        Objectives: 'Roll out agent workspaces to two regions.',
      },
    ],
    [
      'entitlement',
      'Northwind premium support',
      { Account: '@account', Product: 'Cloud Suite', Expires: date(120), 'Included cases': '100' },
    ],
    [
      'safety',
      'Inspect loading dock lighting',
      { Site: 'Warehouse 6', Reported: date(-1), Category: 'Observation' },
    ],
    ['reservation', 'Quarterly planning workshop', { Space: 'Juniper', ...window(2), Attendees: '8' }],
    [
      'control',
      'Quarterly access certification',
      {
        Entity: 'Finance',
        'Test result': 'Pass',
        Evidence: 'Signed reviewer list received.',
        'Next test': date(61),
      },
    ],
    [
      'audit',
      'Revenue systems review',
      { Scope: 'Check access ownership and evidence retention.', Start: date(1), End: date(45) },
    ],
    [
      'issue',
      'Collect missing review attestations',
      { Control: '@control', Risk: '@risk', 'Due date': date(8) },
    ],
    [
      'policy',
      'Supplier review policy',
      {
        Effective: date(15),
        'Review date': date(365),
        'Policy text': 'Complete the due diligence questionnaire before activating a supplier.',
      },
    ],
    [
      'vendor',
      'Alpine annual due diligence',
      { Supplier: '@supplier', 'Inherent risk': 'Medium', Score: '72' },
    ],
    [
      'continuity',
      'Order service recovery',
      {
        Service: '@service',
        'Recovery time (hours)': '2',
        'Recovery point (hours)': '1',
        'Last exercise': date(-45),
      },
    ],
    [
      'privacy',
      'Process data correction request',
      { 'Request type': 'Correction', 'Due date': date(14) },
    ],
    [
      'regulation',
      'Review reporting retention requirements',
      { Authority: 'Internal compliance office', Effective: date(120) },
    ],
    [
      'exposure',
      'Review supported software versions',
      { Disposition: 'Remediate', Score: '5', 'Due date': date(9) },
    ],
    ['security_task', 'Review ownership of dormant accounts', { 'Due date': date(11) }],
    [
      'access',
      'Finance permissions review',
      { System: 'Expenses', Identity: 'Finance Operations', Entitlement: 'Reviewer', Expires: date(60) },
    ],
    [
      'idea',
      'Reduce repeat service desk calls',
      { Value: '80', Effort: '20', Sponsor: 'Support leadership' },
    ],
    ['demand', 'Automate supplier onboarding', { Budget: '25000', Benefit: '53000', Score: '82' }],
    [
      'goal',
      'Cut time to first response',
      { Target: '30', Actual: '23', Unit: 'Percent reduction', 'Due date': date(70) },
    ],
    [
      'project_task',
      'Prototype the request forms',
      { Start: date(1), End: date(10), 'Effort (hours)': '32', 'Progress (%)': '20' },
    ],
    ['epic', 'Simplify returns', { Product: 'Online store', 'Target release': '@release' }],
    [
      'story',
      'Show refund status on the order page',
      {
        Points: '5',
        Sprint: 'Winter 3',
        'Acceptance criteria': 'Display the latest refund date and amount.',
      },
    ],
    [
      'allocation',
      'Design research capacity',
      { Project: '@project', Start: date(3), End: date(35), Hours: '80', Rate: '85' },
    ],
    [
      'application',
      'Merchant console',
      { Service: '@service', 'Annual cost': '54000', Disposition: 'Invest' },
    ],
    [
      'lead',
      'Regional distribution expansion',
      { Company: 'Cedar Works', Contact: 'Charlie Nguyen', Source: 'Referral' },
    ],
    [
      'opportunity',
      'Northwind premium support renewal',
      { Account: '@account', Amount: '64000', 'Probability (%)': '75', 'Close date': date(31) },
    ],
    [
      'order',
      'Northwind training package',
      {
        Account: '@account',
        Product: 'Agent onboarding',
        Quantity: '1',
        Amount: '2800',
        'Delivery date': date(21),
      },
    ],
    ['visit', 'Inspect lobby kiosk', { Location: 'Berlin', ...window(3), Parts: 'Display cable' }],
    [
      'contractor',
      'Cascade Field Services',
      {
        Territory: 'Pacific Northwest',
        Skills: 'Facilities maintenance',
        Rate: '120',
        'Available from': date(1),
      },
    ],
    [
      'sourcing',
      'Video conferencing equipment',
      { Category: 'AV equipment', Budget: '18000', Supplier: '@supplier', 'Due date': date(11) },
    ],
    [
      'invoice',
      'Alpine equipment invoice',
      { Supplier: '@supplier', 'Purchase order': '@purchase', Amount: '1200', 'Due date': date(30) },
    ],
    [
      'legal',
      'Review distribution agreement',
      { Type: 'Contract', Jurisdiction: 'California', 'Due date': date(8) },
    ],
    [
      'contract',
      'Alpine master services agreement',
      { Counterparty: 'Alpine Electronics', Value: '140000', Start: date(30), End: date(395) },
    ],
    [
      'telecom',
      'Activate fiber service',
      { Account: '@account', Circuit: 'SEA-422', Site: 'Seattle', 'Bandwidth (Mbps)': '1000' },
    ],
    [
      'network',
      'Seattle gateway uplink',
      { Site: 'Seattle', Circuit: 'SEA-422', Capacity: '10000', Used: '7200' },
    ],
    [
      'manufacturing',
      'Replacement panel warranty claim',
      {
        Dealer: 'Oak Distribution',
        'Serial number': 'PNL-561',
        'Purchase date': date(-81),
        Cost: '420',
      },
    ],
    [
      'retail',
      'Prepare spring floor display',
      { Store: 'Pearl District', Department: 'Home', 'Visit date': date(7) },
    ],
    [
      'public',
      'Inspect pavement on Market Street',
      {
        Service: 'Road maintenance',
        Location: 'Market & Main',
        Jurisdiction: 'City works',
        'Due date': date(9),
      },
    ],
    [
      'energy',
      'Quarterly energy report',
      {
        Site: 'Fulfillment Center 3',
        'Reporting period': date(-90),
        'Energy (kWh)': '42000',
        'Emissions (tCO2e)': '12',
      },
    ],
    [
      'ot',
      'Conveyor belt service',
      { Plant: 'Building D', 'Production line': 'B', Asset: '@equipment', Window: date(7) + 'T18:00' },
    ],
    [
      'dispute',
      'Duplicate transaction review',
      { 'Transaction reference': 'TX-215', Amount: '149', Reason: 'Duplicate', 'Due date': date(15) },
    ],
    [
      'care',
      'Inspect room ventilation',
      {
        Facility: 'West Pavilion',
        Room: '302',
        Service: 'Facilities',
        'Required by': date(2) + 'T16:30',
      },
    ],
    [
      'journey',
      'Onboard Jordan Lee',
      {
        Employee: 'Jordan Lee',
        Event: 'Onboarding',
        Start: date(9),
        Manager: 'Priya Shah',
        Location: 'Boston',
      },
    ],
    ['hr_task', 'Schedule new hire orientation', { 'Due date': date(7), Activity: 'Orientation' }],
    [
      'catalog_task',
      'Assign a design license',
      { Instructions: 'Add the requester to the design team.' },
    ],
    ['supplier_update', 'Update supplier contact', { Supplier: '@supplier', Contact: 'Terry Brooks' }],
  ]
  return [...entries, ...guideExamples(now)]
}
