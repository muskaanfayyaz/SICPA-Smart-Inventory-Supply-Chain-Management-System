import {
  router,
  json,
  error,
  db,
  requireAuth,
  requireRole,
  roles,
  isRoleError,
} from '@appdeploy/sdk';

const TABLES = ['inventory', 'movements', 'procurement', 'suppliers', 'deliveries', 'audit'] as const;
type TableName = (typeof TABLES)[number];
const isTable = (value: string): value is TableName => TABLES.includes(value as TableName);
const now = () => new Date().toISOString();
const actorName = (ctx: any) => ctx.user?.name || ctx.user?.email || ctx.user?.userId || 'Signed-in user';
const actorEmail = (ctx: any) => ctx.user?.email || ctx.user?.userId || 'Signed-in user';
const isManagerOrOwner = (role: string | undefined) => role === 'manager' || role === 'owner';
const isOperationalEditor = (role: string | undefined) => ['staff', 'manager', 'owner'].includes(role || '');

function auditWrite(user: string, action: string, module: string, recordId: string, details = '') {
  return db.tx.add('audit', [{
    id: 'AUD-' + crypto.randomUUID(),
    user,
    action,
    module,
    recordId,
    details,
    timestamp: now(),
  }]);
}

async function seed() {
  const page = await db.list('inventory', { limit: 1 });
  if (page.items.length) return;

  await db.add('inventory', [
    { itemId: 'DEMO-INK-001', name: 'Security Ink — Blue', category: 'Security Inks', unit: 'Litre', currentQuantity: 84, reservedQuantity: 12, availableQuantity: 72, minimumStockLevel: 30, reorderLevel: 40, location: 'Store A · Shelf 01', status: 'In Stock', description: 'Fictional demonstration material', sample: true },
    { itemId: 'DEMO-INK-002', name: 'Security Ink — Red', category: 'Security Inks', unit: 'Litre', currentQuantity: 18, reservedQuantity: 4, availableQuantity: 14, minimumStockLevel: 20, reorderLevel: 25, location: 'Store A · Shelf 02', status: 'Low Stock', description: 'Fictional demonstration material', sample: true },
    { itemId: 'DEMO-CHEM-003', name: 'Specialty Solvent', category: 'Chemicals', unit: 'Litre', currentQuantity: 0, reservedQuantity: 0, availableQuantity: 0, minimumStockLevel: 10, reorderLevel: 15, location: 'Chemical Store', status: 'Out of Stock', description: 'Fictional demonstration material', sample: true },
    { itemId: 'DEMO-PKG-004', name: 'Tamper-evident Labels', category: 'Packaging', unit: 'Roll', currentQuantity: 240, reservedQuantity: 30, availableQuantity: 210, minimumStockLevel: 60, reorderLevel: 80, location: 'Store B · Rack 03', status: 'In Stock', description: 'Fictional demonstration material', sample: true },
    { itemId: 'DEMO-LAB-005', name: 'Quality Control Vials', category: 'Laboratory', unit: 'Box', currentQuantity: 36, reservedQuantity: 6, availableQuantity: 30, minimumStockLevel: 20, reorderLevel: 24, location: 'Lab Store', status: 'In Stock', description: 'Fictional demonstration material', sample: true },
  ]);
  await db.add('suppliers', [
    { supplierId: 'DEMO-SUP-01', name: 'Northstar Industrial Supplies', contactPerson: 'Demo Contact A', email: 'supplier-a@example.invalid', phone: '+92 300 0000001', address: 'Fictional address, Karachi', categories: 'Chemicals, packaging', status: 'Active', sample: true },
    { supplierId: 'DEMO-SUP-02', name: 'Meridian Materials Co.', contactPerson: 'Demo Contact B', email: 'supplier-b@example.invalid', phone: '+92 300 0000002', address: 'Fictional address, Karachi', categories: 'Laboratory, inks', status: 'Active', sample: true },
  ]);
  await db.add('procurement', [
    { requestId: 'DEMO-PR-001', itemId: 'DEMO-INK-002', itemName: 'Security Ink — Red', requestedQuantity: 80, reason: 'Replenishment threshold reached', preferredSupplier: 'Meridian Materials Co.', requestedBy: 'Sample Inventory Staff', requestDate: now(), requiredDate: '2026-12-10', status: 'Submitted', sample: true },
    { requestId: 'DEMO-PR-002', itemId: 'DEMO-CHEM-003', itemName: 'Specialty Solvent', requestedQuantity: 40, reason: 'Out-of-stock replenishment', preferredSupplier: 'Northstar Industrial Supplies', requestedBy: 'Sample Inventory Staff', requestDate: now(), requiredDate: '2026-12-15', status: 'Under Review', sample: true },
  ]);
  await db.add('deliveries', [
    { deliveryId: 'DEMO-DL-001', requestId: 'DEMO-PR-001', supplierName: 'Meridian Materials Co.', expectedDate: '2026-12-08', orderedQuantity: 80, receivedQuantity: 0, status: 'In Transit', remarks: 'Fictional sample delivery', sample: true },
  ]);
  await db.add('movements', [
    { itemId: 'DEMO-INK-001', itemName: 'Security Ink — Blue', type: 'Stock In', quantity: 20, previousBalance: 64, updatedBalance: 84, reference: 'DEMO-GRN-001', performedBy: 'Sample Inventory Staff', date: now(), sample: true },
    { itemId: 'DEMO-PKG-004', itemName: 'Tamper-evident Labels', type: 'Stock Out', quantity: 10, previousBalance: 250, updatedBalance: 240, reference: 'DEMO-ISS-001', performedBy: 'Sample Inventory Staff', date: now(), sample: true },
  ]);
  await db.add('audit', [
    { user: 'System demonstration', action: 'Seeded sample records', module: 'System', recordId: 'DEMO-SEED', details: 'Fictional data only', timestamp: now() },
  ]);
}

const routes = router({
  'GET /api/bootstrap': [
    requireAuth(),
    async ctx => {
      const assignment = await roles.get();
      if (!assignment) {
        return json({
          role: null,
          provisioningRequired: true,
          user: { userId: ctx.user!.userId, name: ctx.user!.name, email: ctx.user!.email },
        });
      }
      await seed();
      return json({
        role: assignment,
        provisioningRequired: false,
        user: { userId: ctx.user!.userId, name: ctx.user!.name, email: ctx.user!.email },
      });
    },
  ],

  'GET /api/team': [
    requireAuth(),
    requireRole('owner'),
    async () => json(await roles.list()),
  ],
  'POST /api/team/invite': [
    requireAuth(),
    requireRole('owner'),
    async ctx => {
      const body = ctx.body as { email?: string; role?: string };
      if (!body.email?.trim() || !['senior_management', 'manager', 'staff'].includes(body.role || '')) {
        return error('Provide a valid email address and a permitted team role.', 400);
      }
      try {
        const result = await roles.invite({ email: body.email.trim(), role: body.role!, joinPath: '#/join' });
        return json({ emailed: result.emailed, joinUrl: result.emailed ? null : result.joinUrl, expiresAt: result.expiresAt });
      } catch (err) {
        if (isRoleError(err)) return error('Invitation could not be created: ' + err.code, 403);
        throw err;
      }
    },
  ],
  'POST /api/team/join': [
    requireAuth(),
    async ctx => {
      const code = (ctx.body as { code?: string })?.code;
      if (!code) return error('The invitation code is missing.', 400);
      try {
        const assignment = await roles.acceptInvite({ code });
        return json({ role: assignment });
      } catch (err) {
        if (isRoleError(err)) return error('Invitation could not be accepted: ' + err.code, 403);
        throw err;
      }
    },
  ],
  'POST /api/team/:userId/role': [
    requireAuth(),
    requireRole('owner'),
    async ctx => {
      const role = (ctx.body as { role?: string })?.role;
      if (!['senior_management', 'manager', 'staff'].includes(role || '')) return error('Choose a valid role.', 400);
      try {
        const assignment = await roles.assign({ userId: ctx.params.userId, role: role! });
        return json({ role: assignment });
      } catch (err) {
        if (isRoleError(err)) return error('Role assignment failed: ' + err.code, 403);
        throw err;
      }
    },
  ],

  'POST /api/deliveries/:id/receive': [
    requireAuth(),
    requireRole('manager'),
    async ctx => {
      if (!isManagerOrOwner(ctx.role?.role)) return error('Only a Supervisor / Manager or System Administrator can record goods receipts.', 403);
      const quantity = Number((ctx.body as { quantity?: number })?.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0) return error('Receipt quantity must be a positive number.', 400);
      const [delivery] = await db.get<Record<string, any>>('deliveries', [ctx.params.id]);
      if (!delivery) return error('Delivery record was not found.', 404);
      const previousReceived = Number(delivery.receivedQuantity || 0);
      const ordered = Number(delivery.orderedQuantity || 0);
      if (quantity > ordered - previousReceived) return error('Receipt quantity exceeds the remaining ordered quantity.', 409);
      const requests = await db.list('procurement', { limit: 100, appdeploy_system_id: true });
      const request = requests.items.find((item: any) => item.requestId === delivery.requestId) as any;
      if (!request?.itemId) return error('The linked procurement request has no inventory item reference.', 409);
      const inventory = await db.list('inventory', { limit: 100, appdeploy_system_id: true });
      const item = inventory.items.find((row: any) => row.itemId === request.itemId) as any;
      if (!item) return error('The linked inventory item could not be found.', 404);
      const previousBalance = Number(item.currentQuantity || 0);
      const reserved = Number(item.reservedQuantity || 0);
      const updatedBalance = previousBalance + quantity;
      const available = updatedBalance - reserved;
      const receivedTotal = previousReceived + quantity;
      const deliveryStatus = receivedTotal >= ordered ? 'Received' : 'Partially Received';
      const requestStatus = receivedTotal >= Number(request.requestedQuantity || ordered) ? 'Completed' : 'Partially Received';

      const inventoryWrite = db.tx.update('inventory', [{
        id: item.__appdeploy_ddb_id,
        record: { currentQuantity: updatedBalance, availableQuantity: available, status: available <= 0 ? 'Out of Stock' : available <= Number(item.reorderLevel || 0) ? 'Low Stock' : 'In Stock', updatedAt: now() },
        if: { currentQuantity: previousBalance },
      }], { patch: true });
      const deliveryWrite = db.tx.update('deliveries', [{
        id: ctx.params.id,
        record: { receivedQuantity: receivedTotal, status: deliveryStatus, actualDate: deliveryStatus === 'Received' ? now() : delivery.actualDate || null, updatedAt: now() },
        if: { receivedQuantity: previousReceived },
      }], { patch: true });
      const requestWrite = db.tx.update('procurement', [{
        id: request.__appdeploy_ddb_id,
        record: { status: requestStatus, updatedAt: now() },
        if: { status: request.status },
      }], { patch: true });
      const movementWrite = db.tx.add('movements', [{
        id: 'MOV-' + crypto.randomUUID(),
        itemId: item.itemId,
        itemName: item.name,
        type: 'Stock In',
        quantity,
        previousBalance,
        updatedBalance,
        reference: delivery.deliveryId || ctx.params.id,
        performedBy: actorName(ctx),
        date: now(),
        goodsReceipt: true,
      }]);
      const audit = auditWrite(actorEmail(ctx), 'Goods receipt', 'Deliveries', delivery.deliveryId || ctx.params.id, quantity + ' units received; inventory balance ' + previousBalance + ' → ' + updatedBalance);
      try {
        await db.transact([inventoryWrite, deliveryWrite, requestWrite, movementWrite, audit]);
      } catch {
        return error('The receipt could not be committed because one of the records changed. Refresh and retry.', 409);
      }
      return json({ receivedQuantity: receivedTotal, deliveryStatus, requestStatus, previousBalance, updatedBalance });
    },
  ],

  'POST /api/inventory/:id/acknowledge-alert': [
    requireAuth(),
    requireRole('staff'),
    async ctx => {
      const [item] = await db.get<Record<string, any>>('inventory', [ctx.params.id]);
      if (!item) return error('Inventory item was not found.', 404);
      const available = Number(item.availableQuantity ?? item.currentQuantity ?? 0);
      if (item.status === 'Archived' || available > Number(item.reorderLevel || 0)) return error('This item does not currently have an active low-stock alert.', 409);
      const write = db.tx.update('inventory', [{
        id: ctx.params.id,
        record: { alertAcknowledgedAt: now(), alertAcknowledgedBy: actorEmail(ctx), updatedAt: now() },
        if: { currentQuantity: Number(item.currentQuantity || 0) },
      }], { patch: true });
      const audit = auditWrite(actorEmail(ctx), 'Alert acknowledged', 'Inventory', ctx.params.id);
      try {
        await db.transact([write, audit]);
      } catch {
        return error('The alert changed before it could be acknowledged. Refresh and retry.', 409);
      }
      return json({ ok: true });
    },
  ],

  'GET /api/:table': [
    requireAuth(),
    requireRole('staff'),
    async ctx => {
      const table = ctx.params.table;
      if (!isTable(table)) return error('Unknown data module.', 404);
      if (table === 'audit' && ctx.role?.role !== 'owner') return error('Audit history is restricted to the System Administrator.', 403);
      const result = await db.list(table, { limit: 100, appdeploy_system_id: true });
      return json({ items: result.items.map(item => ({ ...item, id: item.__appdeploy_ddb_id })) });
    },
  ],

  'POST /api/:table': [
    requireAuth(),
    requireRole('staff'),
    async ctx => {
      const table = ctx.params.table;
      if (!isTable(table) || table === 'audit') return error('Unknown or restricted data module.', 404);
      const role = ctx.role?.role;
      if (!isOperationalEditor(role)) return error('Your assigned role is read-only for operational records.', 403);

      const body = { ...((ctx.body || {}) as Record<string, any>) };
      if (table === 'movements') {
        const itemId = String(body.itemId || '').trim();
        const type = body.type;
        const quantity = Number(body.quantity);
        if (!itemId || !['Stock In', 'Stock Out'].includes(String(type))) return error('Select a valid inventory item and movement type.', 400);
        if (!Number.isFinite(quantity) || quantity <= 0) return error('Quantity must be a positive number.', 400);
        const inventory = await db.list('inventory', { limit: 100, appdeploy_system_id: true });
        const item = inventory.items.find((row: any) => row.itemId === itemId) as any;
        if (!item) return error('Inventory item was not found.', 404);
        if (item.status === 'Archived') return error('Archived inventory items cannot receive stock movements.', 409);
        const previous = Number(item.currentQuantity || 0);
        const reserved = Number(item.reservedQuantity || 0);
        if (type === 'Stock Out' && quantity > previous - reserved) return error('Insufficient available stock. Stock out was blocked.', 409);
        const updated = type === 'Stock In' ? previous + quantity : previous - quantity;
        const available = updated - reserved;
        const movementId = 'MOV-' + crypto.randomUUID();
        const inventoryWrite = db.tx.update('inventory', [{
          id: item.__appdeploy_ddb_id,
          record: { currentQuantity: updated, availableQuantity: available, status: available <= 0 ? 'Out of Stock' : available <= Number(item.reorderLevel || 0) ? 'Low Stock' : 'In Stock', updatedAt: now() },
          if: { currentQuantity: previous },
        }], { patch: true });
        const movementWrite = db.tx.add('movements', [{
          id: movementId,
          itemId,
          itemName: item.name,
          type,
          quantity,
          previousBalance: previous,
          updatedBalance: updated,
          reference: String(body.reference || ''),
          performedBy: actorName(ctx),
          date: now(),
        }]);
        const audit = auditWrite(actorEmail(ctx), type, 'Inventory', itemId, quantity + ' units; ' + previous + ' → ' + updated);
        try {
          await db.transact([inventoryWrite, movementWrite, audit]);
        } catch {
          return error('The stock balance changed or the transaction could not be committed. Refresh and retry.', 409);
        }
        return json({ id: movementId, previousBalance: previous, updatedBalance: updated }, 201);
      }

      if (['suppliers', 'deliveries'].includes(table) && !isManagerOrOwner(role)) return error('Only a Supervisor / Manager or System Administrator can manage suppliers and deliveries.', 403);
      if (table === 'inventory') {
        if (!String(body.itemId || '').trim() || !String(body.name || '').trim()) return error('Item ID and item name are required.', 400);
        const existing = await db.list('inventory', { limit: 100 });
        if (existing.items.some((item: any) => String(item.itemId).toLowerCase() === String(body.itemId).trim().toLowerCase())) return error('This item ID already exists.', 409);
        const current = Number(body.currentQuantity || 0);
        const reserved = Number(body.reservedQuantity || 0);
        const reorder = Number(body.reorderLevel || 0);
        if (![current, reserved, reorder].every(Number.isFinite) || current < 0 || reserved < 0 || reserved > current || reorder < 0) return error('Stock quantities and reorder thresholds must be valid non-negative numbers.', 400);
        body.itemId = String(body.itemId).trim();
        body.availableQuantity = current - reserved;
        body.status = body.availableQuantity <= 0 ? 'Out of Stock' : body.availableQuantity <= reorder ? 'Low Stock' : 'In Stock';
      }
      if (table === 'procurement') {
        const qty = Number(body.requestedQuantity);
        if (!body.itemId || !Number.isFinite(qty) || qty <= 0) return error('Select an item and enter a positive requested quantity.', 400);
        body.requestedBy = actorName(ctx);
        body.requestedByEmail = actorEmail(ctx);
        body.requestDate = body.requestDate || now();
        body.status = body.status || 'Draft';
      }
      if (table === 'deliveries') {
        const ordered = Number(body.orderedQuantity);
        if (!body.deliveryId || !body.requestId || !Number.isFinite(ordered) || ordered <= 0) return error('Delivery ID, procurement request and positive ordered quantity are required.', 400);
        body.receivedQuantity = 0;
        body.status = body.status || 'Expected';
      }
      body.createdBy = actorEmail(ctx);
      body.createdAt = now();
      const add = db.tx.add(table, [body]);
      const audit = auditWrite(actorEmail(ctx), 'Created', table, String(body.itemId || body.requestId || body.supplierId || body.deliveryId || 'new record'));
      try {
        const [ids] = await db.transact([add, audit]);
        if (!ids[0]) return error('The record could not be created.', 500);
        return json({ id: ids[0] }, 201);
      } catch {
        return error('The record could not be saved. Refresh and retry.', 409);
      }
    },
  ],

  'PUT /api/:table/:id': [
    requireAuth(),
    requireRole('staff'),
    async ctx => {
      const table = ctx.params.table;
      if (!isTable(table) || table === 'movements' || table === 'audit') return error('This record cannot be edited.', 403);
      const role = ctx.role?.role;
      if (table === 'inventory' && !isOperationalEditor(role)) return error('Your assigned role is read-only for inventory records.', 403);
      if (table === 'procurement' && !isManagerOrOwner(role)) return error('Only a Supervisor / Manager or System Administrator can review procurement requests.', 403);
      if (['suppliers', 'deliveries'].includes(table) && !isManagerOrOwner(role)) return error('Only a Supervisor / Manager or System Administrator can edit this module.', 403);

      const [old] = await db.get<Record<string, any>>(table, [ctx.params.id]);
      if (!old) return error('Record not found.', 404);
      const patch = { ...((ctx.body || {}) as Record<string, any>) };
      if (table === 'inventory') {
        if (patch.currentQuantity !== undefined && Number(patch.currentQuantity) !== Number(old.currentQuantity || 0)) return error('Use Stock In / Stock Out to change quantities so every balance change is recorded.', 409);
        const current = Number(old.currentQuantity || 0);
        const reserved = Number(patch.reservedQuantity ?? old.reservedQuantity ?? 0);
        const reorder = Number(patch.reorderLevel ?? old.reorderLevel ?? 0);
        if (![reserved, reorder].every(Number.isFinite) || reserved < 0 || reserved > current || reorder < 0) return error('Reserved quantity and reorder level must be valid; reserved stock cannot exceed current stock.', 400);
        patch.availableQuantity = current - reserved;
        patch.status = patch.status === 'Archived' ? 'Archived' : patch.availableQuantity <= 0 ? 'Out of Stock' : patch.availableQuantity <= reorder ? 'Low Stock' : 'In Stock';
        if (patch.itemId && String(patch.itemId).toLowerCase() !== String(old.itemId).toLowerCase()) {
          const existing = await db.list('inventory', { limit: 100 });
          if (existing.items.some((item: any) => item.itemId && String(item.itemId).toLowerCase() === String(patch.itemId).toLowerCase())) return error('This item ID already exists.', 409);
        }
      }
      if (table === 'procurement' && patch.status) {
        if (!['Draft', 'Submitted', 'Under Review', 'Approved', 'Rejected', 'Ordered', 'Partially Received', 'Completed'].includes(patch.status)) return error('Invalid procurement status.', 400);
        if (['Approved', 'Rejected'].includes(patch.status)) {
          if (old.requestedByEmail && old.requestedByEmail === actorEmail(ctx)) return error('You cannot approve or reject your own procurement request.', 403);
          if (patch.status === 'Rejected' && !String(patch.decisionReason || '').trim()) return error('A rejection reason is required.', 400);
          patch.reviewedBy = actorEmail(ctx);
          patch.decisionAt = now();
        }
      }
      if (table === 'deliveries' && patch.receivedQuantity !== undefined && Number(patch.receivedQuantity) !== Number(old.receivedQuantity || 0)) return error('Use the Record goods receipt action to update received quantities and inventory together.', 409);

      patch.updatedAt = now();
      const write = db.tx.update(table, [{ id: ctx.params.id, record: patch, if: { updatedAt: old.updatedAt } }], { patch: true });
      const audit = auditWrite(actorEmail(ctx), 'Updated', table, ctx.params.id);
      try {
        const [updated] = await db.transact([write, audit]);
        if (!updated[0]) return error('The record changed before your update was committed. Refresh and retry.', 409);
        return json({ ok: true });
      } catch {
        return error('The record could not be updated. Refresh and retry.', 409);
      }
    },
  ],

  'DELETE /api/inventory/:id': [
    requireAuth(),
    requireRole('staff'),
    async ctx => {
      if (!isOperationalEditor(ctx.role?.role)) return error('Your assigned role cannot archive inventory.', 403);
      const [item] = await db.get<Record<string, any>>('inventory', [ctx.params.id]);
      if (!item) return error('Inventory item was not found.', 404);
      const write = db.tx.update('inventory', [{
        id: ctx.params.id,
        record: { status: 'Archived', updatedAt: now() },
        if: { updatedAt: item.updatedAt },
      }], { patch: true });
      const audit = auditWrite(actorEmail(ctx), 'Archived', 'Inventory', ctx.params.id);
      try {
        await db.transact([write, audit]);
        return json({ ok: true });
      } catch {
        return error('The item could not be archived. Refresh and retry.', 409);
      }
    },
  ],
});

const roleSetup = roles.configure({ roles: ['owner', 'senior_management', 'manager', 'staff'] });
export const handler = async (event: any) => {
  await roleSetup;
  return routes(event);
};
