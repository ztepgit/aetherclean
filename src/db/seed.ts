import { config } from 'dotenv';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { bookings, businessSettings, services } from './schema';

config({ path: '.env.local' });

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
    throw new Error('Missing DIRECT_URL or DATABASE_URL in .env.local');
}

const client = postgres(connectionString, { max: 1 });
const db = drizzle(client);

function getBangkokToday(): Date {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Bangkok',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(new Date());

    const y = Number(parts.find((p) => p.type === 'year')!.value);
    const m = Number(parts.find((p) => p.type === 'month')!.value);
    const d = Number(parts.find((p) => p.type === 'day')!.value);
    return new Date(Date.UTC(y, m - 1, d));
}

function addWorkingDays(anchor: Date, offset: number): string {
  const cursor = new Date(anchor);

  cursor.setUTCDate(cursor.getUTCDate() + offset);

  return cursor.toISOString().slice(0, 10);
}

function computeSlot(dateStr: string, startHHmm: string, durationMinutes: number) {
    const startsAt = new Date(`${dateStr}T${startHHmm}:00+07:00`);
    const endsAt = new Date(startsAt.getTime() + durationMinutes * 60_000);
    const endTime = endsAt.toLocaleTimeString('en-GB', {
        timeZone: 'Asia/Bangkok',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    });
    return { startsAt, endsAt, endTime };
}

async function main() {
    await db
        .insert(businessSettings)
        .values({
            id: 1,
            businessName: 'AetherClean',
            openingTime: '09:00',
            closingTime: '18:00',
            workingDays: [0,1, 2, 3, 4, 5, 6],
            bufferMinutes: 30,
            slotIntervalMinutes: 30,
            cancelNoticeHours: 24,
            timezone: 'Asia/Bangkok',
        })
        .onConflictDoNothing();

    await db
        .insert(services)
        .values([
            {
                name: 'Home Cleaning',
                slug: 'home-cleaning',
                badgeLabel: 'Signature',
                description:
                    'Full-home detailed cleaning for bedrooms, living areas, kitchens, and bathrooms with eco-safe solutions.',
                durationMinutes: 180,
                price: '2500.00',
                displayOrder: 1,
            },
            {
                name: 'Condo Cleaning',
                slug: 'condo-cleaning',
                badgeLabel: 'Popular',
                description:
                    'Fast, meticulous apartment and condominium refresh tailored for modern city living spaces.',
                durationMinutes: 120,
                price: '1500.00',
                displayOrder: 2,
            },
            {
                name: 'High Place Cleaning',
                slug: 'high-place-cleaning',
                badgeLabel: 'Deep Clean',
                description:
                    'Specialized dusting and glass detailing for chandeliers, high ceilings, lofts, and curtain rails.',
                durationMinutes: 180,
                price: '3200.00',
                displayOrder: 3,
            },
            {
                name: 'Factory Cleaning',
                slug: 'factory-cleaning',
                badgeLabel: 'Commercial',
                description:
                    'Industrial floor degreasing, warehouse sanitization, and high-bay dust removal with safety gear.',
                durationMinutes: 300,
                price: '8500.00',
                displayOrder: 4,
            },
            {
                name: 'Restaurant Cleaning',
                slug: 'restaurant-cleaning',
                badgeLabel: 'Commercial',
                description:
                    'Deep kitchen hood degreasing, stainless surface polishing, and dining area hygiene reset.',
                durationMinutes: 240,
                price: '4900.00',
                displayOrder: 5,
            },
        ])
        .onConflictDoNothing();

    const allServices = await db.select().from(services);
    const bySlug = new Map(allServices.map((s) => [s.slug, s]));
    const getService = (slug: string) => {
        const found = bySlug.get(slug);
        if (!found) throw new Error(`Service not found for slug: ${slug}`);
        return found;
    };

    const anchor = getBangkokToday();
    const demoSeed: Array<{
        bookingRef: string;
        slug: string;
        workingDayOffset: number;
        startTime: string;
        customerName: string;
        phone: string;
        address: string;
        description: string;
        status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
    }> = [
            {
                bookingRef: 'DEMO-001',
                slug: 'condo-cleaning',
                workingDayOffset: -4,
                startTime: '10:00',
                customerName: 'Napat Srisuk',
                phone: '081-234-1001',
                address: '128 Sukhumvit 39, Watthana, Bangkok',
                description: '2BR condo move-in prep, bring glass kit.',
                status: 'completed',
            },
            {
                bookingRef: 'DEMO-002',
                slug: 'home-cleaning',
                workingDayOffset: -3,
                startTime: '09:30',
                customerName: 'Pimchanok Chaiyaporn',
                phone: '089-412-2202',
                address: '45 Ratchaphruek Rd, Nonthaburi',
                description: 'Focus on kitchen backsplash & guest bath.',
                status: 'completed',
            },
            {
                bookingRef: 'DEMO-003',
                slug: 'restaurant-cleaning',
                workingDayOffset: -2,
                startTime: '13:00',
                customerName: 'Krua Arom Bistro',
                phone: '086-778-3303',
                address: '19 Ari Soi 4, Phaya Thai, Bangkok',
                description: 'After-lunch hood and floor degreasing.',
                status: 'completed',
            },
            {
                bookingRef: 'DEMO-004',
                slug: 'high-place-cleaning',
                workingDayOffset: -1,
                startTime: '11:00',
                customerName: 'Voravut Tang',
                phone: '084-901-4404',
                address: '88/12 Rama 9 Rd, Huai Khwang, Bangkok',
                description: 'Double-height living room glass & chandelier.',
                status: 'cancelled',
            },
            {
                bookingRef: 'DEMO-005',
                slug: 'condo-cleaning',
                workingDayOffset: 0,
                startTime: '09:30',
                customerName: 'Chanida Lim',
                phone: '082-335-5505',
                address: '210 Sathorn Soi 10, Bang Rak, Bangkok',
                description: 'Weekly refresh, pet-safe solution please.',
                status: 'confirmed',
            },
            {
                bookingRef: 'DEMO-006',
                slug: 'home-cleaning',
                workingDayOffset: 0,
                startTime: '13:30',
                customerName: 'Tanakorn Wong',
                phone: '085-612-6606',
                address: '72 Chaengwattana Rd, Pak Kret, Nonthaburi',
                description: 'Focus on 2nd floor bedrooms and windows.',
                status: 'pending',
            },
            {
                bookingRef: 'DEMO-007',
                slug: 'restaurant-cleaning',
                workingDayOffset: 1,
                startTime: '09:00',
                customerName: 'Sora Cafe & Kitchen',
                phone: '092-118-7707',
                address: '54 Thonglor Soi 13, Watthana, Bangkok',
                description: 'Full stainless counter & exhaust wipe-down.',
                status: 'confirmed',
            },
            {
                bookingRef: 'DEMO-008',
                slug: 'high-place-cleaning',
                workingDayOffset: 2,
                startTime: '10:00',
                customerName: 'Siriporn K.',
                phone: '087-449-8808',
                address: '9/9 Vibhavadi Rangsit, Chatuchak, Bangkok',
                description: 'Ceiling vents and upper mezzanine rails.',
                status: 'confirmed',
            },
            {
                bookingRef: 'DEMO-009',
                slug: 'factory-cleaning',
                workingDayOffset: 3,
                startTime: '09:00',
                customerName: 'Apex Packaging Co.',
                phone: '080-555-9909',
                address: '304 Bangna-Trad Km.18, Samut Prakan',
                description: 'Main loading zone + restroom sanitization.',
                status: 'confirmed',
            },
            {
                bookingRef: 'DEMO-010',
                slug: 'condo-cleaning',
                workingDayOffset: 4,
                startTime: '14:00',
                customerName: 'Anan Rattana',
                phone: '091-224-1110',
                address: '18 Phahonyothin Rd, Lat Yao, Bangkok',
                description: '1BR studio deep dust before guests arrive.',
                status: 'pending',
            },
            {
                bookingRef: 'DEMO-011',
                slug: 'home-cleaning',
                workingDayOffset: 5,
                startTime: '10:00',
                customerName: 'Kanokwan M.',
                phone: '088-671-1211',
                address: '61 Ngamwongwan Rd, Mueang Nonthaburi',
                description: 'Standard 3-hour full house detailing.',
                status: 'pending',
            },
            {
                bookingRef: 'DEMO-012',
                slug: 'restaurant-cleaning',
                workingDayOffset: 6,
                startTime: '12:00',
                customerName: 'Baan Mai Noodle Bar',
                phone: '083-990-1312',
                address: '101 Ladprao 71, Wang Thonglang, Bangkok',
                description: 'Grease trap surround and front glass doors.',
                status: 'pending',
            },
        ];

    const bookingValues = demoSeed.map((row) => {
        const svc = getService(row.slug);
        const bookingDate = addWorkingDays(anchor, row.workingDayOffset);
        const { startsAt, endsAt, endTime } = computeSlot(
            bookingDate,
            row.startTime,
            svc.durationMinutes
        );
        return {
            bookingRef: row.bookingRef,
            userId: null,
            serviceId: svc.id,
            serviceNameSnapshot: svc.name,
            priceSnapshot: svc.price,
            customerName: row.customerName,
            phone: row.phone,
            address: row.address,
            description: row.description,
            bookingDate,
            startTime: row.startTime,
            endTime,
            startsAt,
            endsAt,
            bufferMinutesSnapshot: 30,
            status: row.status,
            calendarSyncStatus: 'demo_skipped' as const,
            isDemo: true,
        };
    });

    await db.insert(bookings).values(bookingValues).onConflictDoNothing();
    console.log(
        `Seed complete: 5 services, 1 business setting, ${bookingValues.length} demo bookings processed.`
    );
}

main()
    .catch((err) => {
        console.error('Seed failed:', err);
        process.exitCode = 1;
    })
    .finally(async () => {
        await client.end();
    });
