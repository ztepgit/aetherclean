import {
  boolean,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const userRoleEnum = pgEnum('user_role', [
  'customer',
  'admin',
  'demo_admin',
]);

export const bookingStatusEnum = pgEnum('booking_status', [
  'pending',
  'confirmed',
  'completed',
  'cancelled',
]);

export const syncStatusEnum = pgEnum('sync_status', [
  'pending',
  'synced',
  'failed',
  'demo_skipped',
]);

export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey(), // FK -> auth.users(id) เพิ่มใน custom migration
  email: text('email').notNull().unique(),
  fullName: text('full_name'),
  avatarUrl: text('avatar_url'),
  role: userRoleEnum('role').notNull().default('customer'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const services = pgTable(
  'services',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    badgeLabel: text('badge_label'),
    description: text('description').notNull(),
    imageUrl: text('image_url'),
    durationMinutes: integer('duration_minutes').notNull(),
    price: numeric('price', { precision: 10, scale: 2 }).notNull().default('0'),
    displayOrder: integer('display_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index('idx_services_active_order').on(t.isActive, t.displayOrder)]
);

export const businessSettings = pgTable('business_settings', {
  id: smallint('id').primaryKey().default(1),
  businessName: text('business_name').notNull().default('AetherClean'),
  openingTime: time('opening_time').notNull().default('09:00'),
  closingTime: time('closing_time').notNull().default('18:00'),
  workingDays: integer('working_days')
    .array()
    .notNull()
    .default([0, 1, 2, 3, 4, 5, 6]),
  bufferMinutes: integer('buffer_minutes').notNull().default(30),
  slotIntervalMinutes: integer('slot_interval_minutes').notNull().default(30),
  cancelNoticeHours: integer('cancel_notice_hours').notNull().default(24),
  timezone: text('timezone').notNull().default('Asia/Bangkok'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingRef: text('booking_ref').notNull().unique(),
    userId: uuid('user_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'restrict' }),
    serviceNameSnapshot: text('service_name_snapshot').notNull(),
    priceSnapshot: numeric('price_snapshot', {
      precision: 10,
      scale: 2,
    }).notNull(),
    customerName: text('customer_name').notNull(),
    phone: text('phone').notNull(),
    address: text('address').notNull(),
    description: text('description'),
    bookingDate: date('booking_date').notNull(),
    startTime: time('start_time').notNull(),
    endTime: time('end_time').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    bufferMinutesSnapshot: integer('buffer_minutes_snapshot')
      .notNull()
      .default(30),
    status: bookingStatusEnum('status').notNull().default('pending'),
    googleEventId: text('google_event_id').unique(),
    calendarSyncStatus: syncStatusEnum('calendar_sync_status')
      .notNull()
      .default('pending'),
    calendarSyncError: text('calendar_sync_error'),
    calendarSyncAttempts: integer('calendar_sync_attempts')
      .notNull()
      .default(0),
    calendarSyncedAt: timestamp('calendar_synced_at', { withTimezone: true }),
    idempotencyKey: uuid('idempotency_key').unique(),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('idx_bookings_date_status').on(t.bookingDate, t.status),
    index('idx_bookings_user_created').on(t.userId, t.createdAt),
    index('idx_bookings_demo_date').on(t.isDemo, t.bookingDate),
  ]
);

export const googleCalendarTokens = pgTable('google_calendar_tokens', {
  id: smallint('id').primaryKey().default(1),
  provider: text('provider').notNull().default('google'),
  encryptedAccessToken: text('encrypted_access_token'),
  encryptedRefreshToken: text('encrypted_refresh_token').notNull(),
  expiryDate: timestamp('expiry_date', { withTimezone: true }),
  calendarId: text('calendar_id').notNull().default('primary'),
  connectedEmail: text('connected_email'),
  connectionStatus: text('connection_status').notNull().default('connected'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
