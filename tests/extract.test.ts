import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractFields } from '../shared/extract.ts'
import { field } from '../shared/model.ts'
test('Labelled text retains source line numbers and never overwrites values or guesses links', () => {
  const fields = [
    field('Product'),
    field('Service level', 'select', ['Standard', 'Priority']),
    field('Order', '@order'),
    field('Count', 'number'),
    field('Limit', 'money'),
    field('Start', 'date'),
    field('End', 'date'),
    field('Assigned to'),
    field('Country'),
  ]
  const text = [
    'Product: Alpha',
    'service   level = priority',
    'Order: ORD10001',
    'Count: 15 pcs',
    'Limit: 12.50',
    'Start: 2026-02-29',
    'End: 2028-02-29',
    'Assigned to: Alex',
    'Country: US',
    'COUNTRY: CA',
    'Other: Ignore',
  ].join('\n')
  assert.deepEqual(extractFields(text, fields, { Product: 'Original' }), [
    { label: 'Service level', line: 2, proposed: 'Priority' },
    { label: 'Limit', line: 5, proposed: '12.50' },
    { label: 'End', line: 7, proposed: '2028-02-29' },
  ])
  assert.deepEqual(extractFields('Service level: nope\nCount: Infinity\nLimit: 0xA', fields, {}), [])
})
