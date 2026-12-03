const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const source = readFileSync(join(__dirname, '../app.js'), 'utf8');
function quote(overrides = {}, selections = {}, extraLines = []) {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, { addEventListener(event, handler) { this[event] = handler; } });
    return elements.get(id);
  };
  const line = { service_type: 'Express', from_zone: 'North', to_zone: 'South', basis: 'per_km', rate: 2, min_charge: 30, ...overrides };
  const context = vm.createContext({
    document: { getElementById: element },
    supabase: { createClient: () => ({ auth: { getSession: async () => ({ data: { session: null } }) } }) },
    fixture: [line, ...extraLines],
  });
  vm.runInContext(source, context);
  vm.runInContext('lines = fixture', context);
  for (const [id, value] of Object.entries({ service: 'Express', origin: 'North', zone: 'South', qty: '4', ...selections })) element(id).value = value;
  element('quoteBtn').click();
  return element('quoteOut').hidden ? element('quoteError').textContent : element('quoteOut').textContent;
}

for (const basis of ['per_km', 'per_hour', 'per_pallet', 'per_job']) {
  test('applies the configured minimum to ' + basis, () => {
    assert.equal(quote({ basis }), '$30.00 ex-GST, before FAF');
  });
}
test('retains flat and quantity pricing above minimum and honours caps', () => {
  assert.match(quote({ basis: 'per_job', rate: 40 }), /^\$40\.00 /);
  assert.match(quote({ rate: 10 }), /^\$40\.00 /);
  assert.match(quote({ rate: 10, max_charge: 35 }), /^\$35\.00 /);
  assert.match(quote({ min_charge: null }), /^\$8\.00 /);
});
test('requires the requested origin and an inclusive quantity band', () => {
  assert.match(quote({}, { origin: 'East' }), /No rate/);
  assert.match(quote({ min_qty: 4, max_qty: 4 }), /^\$30\.00 /);
  assert.match(quote({ max_qty: 3 }), /No rate/);
});
test('refuses ambiguous bands and invalid inputs', () => {
  assert.match(quote({}, {}, [{ service_type: 'Express', from_zone: 'North', to_zone: 'South' }]), /Overlapping/);
  assert.match(quote({ rate: null }), /missing/);
  assert.match(quote({}, { qty: 'Infinity' }), /quantity above zero/);
});
