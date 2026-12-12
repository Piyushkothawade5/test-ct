import { pgTable, text, timestamp, boolean, serial, integer, jsonb, numeric, customType, doublePrecision, date } from 'drizzle-orm/pg-core'
import type { CoreSlot } from '@/lib/items/types'

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
})

export const notification = pgTable('notification', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull(),
  title: text('title').notNull(),
  body: text('body'),
  href: text('href'),
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('emailVerified').notNull().default(false),
  image: text('image'),
  role: text('role').notNull().default('viewer'),
  active: boolean('active').notNull().default(true),
  initials: text('initials'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expiresAt').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
  ipAddress: text('ipAddress'),
  userAgent: text('userAgent'),
  userId: text('userId')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
})

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('accountId').notNull(),
  providerId: text('providerId').notNull(),
  userId: text('userId')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('accessToken'),
  refreshToken: text('refreshToken'),
  idToken: text('idToken'),
  accessTokenExpiresAt: timestamp('accessTokenExpiresAt'),
  refreshTokenExpiresAt: timestamp('refreshTokenExpiresAt'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expiresAt').notNull(),
  createdAt: timestamp('createdAt').defaultNow(),
  updatedAt: timestamp('updatedAt').defaultNow(),
})

export const swgSize = pgTable('swg_size', {
  gauge: integer('gauge').primaryKey(),
  diameterMm: numeric('diameter_mm').notNull(),
})

export const coreMaterial = pgTable('core_material', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  active: boolean('active').notNull().default(true),
})

export const item = pgTable('item', {
  id: serial('id').primaryKey(),
  itemCode: text('item_code').notNull().unique(),
  itemType: text('item_type').$type<'CT' | 'VT'>().notNull().default('CT'),
  ctType: text('ct_type'),
  customerPartCode: text('customer_part_code'),
  defaultCustomer: text('default_customer'),
  primaryRatios: jsonb('primary_ratios').$type<number[]>().notNull().default([]),
  secondaryRatios: jsonb('secondary_ratios').$type<number[]>().notNull().default([]),
  cores: jsonb('cores').$type<CoreSlot[]>().notNull().default([]),
  ratedVoltage: text('rated_voltage'),
  bil: text('bil'),
  frequencyHz: integer('frequency_hz'),
  stc: text('stc'),
  secondaryTerminal: text('secondary_terminal'),
  dimensions: text('dimensions'),
  referenceStandard: text('reference_standard'),
  insulationClass: text('insulation_class'),
  gaDrawing: text('ga_drawing'),
  refTi: text('ref_ti'),
  primaryTurns: integer('primary_turns'),
  primaryCopper: text('primary_copper'),
  former: text('former'),
  primaryLengthMm: doublePrecision('primary_length_mm'),
  primaryWeightKg: doublePrecision('primary_weight_kg'),
  totalWeightKg: doublePrecision('total_weight_kg'),
  createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const itemDrawing = pgTable('item_drawing', {
  itemId: integer('item_id')
    .primaryKey()
    .references(() => item.id, { onDelete: 'cascade' }),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  data: bytea('data').notNull(),
  uploadedBy: text('uploaded_by').references(() => user.id, { onDelete: 'set null' }),
  uploadedAt: timestamp('uploaded_at').notNull().defaultNow(),
})

export const appSetting = pgTable('app_setting', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const tiCounter = pgTable('ti_counter', {
  fyStart: integer('fy_start').primaryKey(),
  lastSeq: integer('last_seq').notNull().default(0),
})

export const workOrder = pgTable('work_order', {
  id: serial('id').primaryKey(),
  tiNumber: text('ti_number').notNull().unique(),
  tiYear: integer('ti_year').notNull(),
  tiSeq: integer('ti_seq').notNull(),
  itemId: integer('item_id')
    .notNull()
    .references(() => item.id, { onDelete: 'restrict' }),
  woNumber: text('wo_number').notNull(),
  customer: text('customer').notNull(),
  poNumber: text('po_number'),
  poDate: date('po_date', { mode: 'string' }),
  poItemNumber: text('po_item_number'),
  quantity: integer('quantity').notNull(),
  specificationNote: text('specification_note'),
  serialPrefix: text('serial_prefix'),
  serialStart: integer('serial_start'),
  serialEnd: integer('serial_end'),
  serialManual: boolean('serial_manual').notNull().default(false),
  tiChecked: boolean('ti_checked').notNull().default(false),
  createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const labelTemplate = pgTable('label_template', {
  id: serial('id').primaryKey(),
  itemCode: text('item_code').notNull(),
  rowCount: integer('row_count').notNull(),
  widthMm: numeric('width_mm').notNull().default('100'),
  heightMm: numeric('height_mm').notNull().default('35'),
  requiresLabel: boolean('requires_label').notNull().default(true),
  requiresBarcode: boolean('requires_barcode').notNull().default(false),
  barcodeSymbology: text('barcode_symbology').notNull().default('code128'),
  barcodeValue: text('barcode_value').notNull().default('{{serial}}'),
  printerName: text('printer_name'),
  elements: jsonb('elements').$type<import('@/lib/labels/types').LabelElement[]>().notNull().default([]),
  createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const labelPrint = pgTable('label_print', {
  id: serial('id').primaryKey(),
  tiId: integer('ti_id')
    .notNull()
    .references(() => technicalInstruction.id, { onDelete: 'cascade' }),
  templateId: integer('template_id').references(() => labelTemplate.id, { onDelete: 'set null' }),
  quantity: integer('quantity').notNull(),
  copies: integer('copies').notNull().default(1),
  kind: text('kind').$type<'new' | 'reprint'>().notNull().default('new'),
  unlockId: integer('unlock_id'),
  status: text('status').$type<'reserved' | 'printed' | 'failed'>().notNull().default('reserved'),
  printerName: text('printer_name'),
  error: text('error'),
  createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  completedAt: timestamp('completed_at'),
})

export const labelSerial = pgTable('label_serial', {
  id: serial('id').primaryKey(),
  tiId: integer('ti_id')
    .notNull()
    .references(() => technicalInstruction.id, { onDelete: 'cascade' }),
  printId: integer('print_id').references(() => labelPrint.id, { onDelete: 'set null' }),
  serial: text('serial').notNull().unique(),
  status: text('status').$type<'reserved' | 'printed' | 'failed'>().notNull().default('reserved'),
  printCount: integer('print_count').notNull().default(0),
  printedAt: timestamp('printed_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

export const labelUnlockRequest = pgTable('label_unlock_request', {
  id: serial('id').primaryKey(),
  tiId: integer('ti_id')
    .notNull()
    .references(() => technicalInstruction.id, { onDelete: 'cascade' }),
  fromSerial: text('from_serial').notNull(),
  toSerial: text('to_serial').notNull(),
  serialCount: integer('serial_count').notNull(),
  copies: integer('copies').notNull().default(1),
  reason: text('reason').notNull(),
  status: text('status').$type<'pending' | 'approved' | 'rejected' | 'used'>().notNull().default('pending'),
  requestedBy: text('requested_by').references(() => user.id, { onDelete: 'set null' }),
  decidedBy: text('decided_by').references(() => user.id, { onDelete: 'set null' }),
  decisionNote: text('decision_note'),
  decidedAt: timestamp('decided_at'),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

export const technicalInstruction = pgTable('technical_instruction', {
  id: serial('id').primaryKey(),
  workOrderId: integer('work_order_id')
    .notNull()
    .unique()
    .references(() => workOrder.id, { onDelete: 'cascade' }),
  status: text('status').$type<'pending_check' | 'checked' | 'rejected'>().notNull().default('pending_check'),
  revision: integer('revision').notNull().default(0),
  revisionNote: text('revision_note'),
  note: text('note'),
  data: jsonb('data').$type<import('@/lib/ti/types').TiData>().notNull(),
  corrections: jsonb('corrections').$type<import('@/lib/ti/types').TiCorrection[]>().notNull().default([]),
  rejectionNote: text('rejection_note'),
  createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  preparedBy: text('prepared_by').references(() => user.id, { onDelete: 'set null' }),
  preparedAt: timestamp('prepared_at'),
  checkedBy: text('checked_by').references(() => user.id, { onDelete: 'set null' }),
  checkedAt: timestamp('checked_at'),
  approverId: text('approver_id').references(() => user.id, { onDelete: 'set null' }),
  reopenedBy: text('reopened_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})
