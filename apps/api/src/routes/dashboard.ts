import { and, asc, count, eq, isNull, lte, notInArray, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import {
  assetAssignments,
  assets,
  audits,
  consumables,
  employees,
  licenses,
  sites,
  tickets,
} from '../db/schema.ts';
import { auditSummary } from './audits.ts';
import { today, type RouteDeps } from './context.ts';

/** Peringatan muncul 60 hari sebelum garansi atau lisensi berakhir. */
const WARN_DAYS = 60;

export function dashboardRoutes(app: FastifyInstance, { db }: RouteDeps) {
  app.get('/dashboard', async () => {
    const [bySite, overdue, openTickets, expiring, lowStock, warranties, openAudits] =
      await Promise.all([
        db
          .select({ siteId: sites.id, site: sites.name, status: assets.status, n: count() })
          .from(assets)
          .innerJoin(sites, eq(sites.id, assets.siteId))
          .groupBy(sites.id, assets.status)
          .orderBy(asc(sites.name)),
        db
          .select({
            assetId: assets.id,
            tag: assets.tag,
            name: assets.name,
            employee: employees.name,
            daysLate: sql<number>`${today} - ${assetAssignments.dueDate}`,
          })
          .from(assetAssignments)
          .innerJoin(assets, eq(assets.id, assetAssignments.assetId))
          .innerJoin(employees, eq(employees.id, assetAssignments.employeeId))
          .where(
            and(isNull(assetAssignments.checkedInAt), sql`${assetAssignments.dueDate} < ${today}`),
          )
          .orderBy(asc(assetAssignments.dueDate)),
        db
          .select({
            id: tickets.id,
            number: tickets.number,
            title: tickets.title,
            status: tickets.status,
            tag: assets.tag,
            days: sql<number>`${today} - (${tickets.openedAt} at time zone 'Asia/Jakarta')::date`,
          })
          .from(tickets)
          .innerJoin(assets, eq(assets.id, tickets.assetId))
          .where(isNull(tickets.closedAt))
          .orderBy(asc(tickets.openedAt)),
        db
          .select({
            id: licenses.id,
            name: licenses.name,
            daysLeft: sql<number>`${licenses.expiresOn} - ${today}`,
          })
          .from(licenses)
          .where(and(licenses.isActive, sql`${licenses.expiresOn} <= ${today} + ${WARN_DAYS}::int`))
          .orderBy(asc(licenses.expiresOn)),
        db
          .select({
            id: consumables.id,
            name: consumables.name,
            unit: consumables.unit,
            stock: consumables.stock,
            minStock: consumables.minStock,
            site: sites.name,
          })
          .from(consumables)
          .innerJoin(sites, eq(sites.id, consumables.siteId))
          .where(and(consumables.isActive, lte(consumables.stock, consumables.minStock)))
          .orderBy(asc(consumables.stock)),
        db
          .select({
            assetId: assets.id,
            tag: assets.tag,
            name: assets.name,
            daysLeft: sql<number>`${assets.warrantyUntil} - ${today}`,
          })
          .from(assets)
          .where(
            and(
              notInArray(assets.status, ['lost', 'retired']),
              sql`${assets.warrantyUntil} between ${today} and ${today} + ${WARN_DAYS}::int`,
            ),
          )
          .orderBy(asc(assets.warrantyUntil)),
        auditSummary(db).where(eq(audits.status, 'open')).orderBy(asc(audits.startedAt)),
      ]);
    return { bySite, overdue, openTickets, expiring, lowStock, warranties, openAudits };
  });
}
