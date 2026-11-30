import 'server-only';
import { parseWith } from '@/lib/api/validate';

import { NotFoundError, ValidationError } from '@/lib/api/errors';
import { diffSnapshots, recordAudit } from '@/lib/audit';
import { builtinRef, parseImageRef } from '@/lib/content/image-ref';
import { db, type DbClient } from '@/lib/db';
import { lagosLocalToDate } from '@/lib/dates';
import { assertCan } from '@/lib/rbac/guard';
import { autoNewsPhoto } from '@/lib/news-photo';
import { slugify } from '@/lib/utils';
import { eventSchema, newsSchema } from '@/lib/validation/admin';
import type { EventCategory, NewsCategory, Prisma } from '@/generated/prisma/client';

import { findMediaByIds } from './media-service';
import { resolveImages, type ResolvedImage } from './site-content';
import { auditActorFor, auditContextFor, type Paginated, type ServiceActor } from './types';

/** Website news and calendar: public reads plus staff CRUD. */

const uniqueSlug = async (
  client: DbClient,
  base: string,
  table: 'news' | 'event',
  excludeId?: string,
): Promise<string> => {
  const root = slugify(base) || 'item';
  for (let attempt = 1; attempt < 50; attempt += 1) {
    const candidate = attempt === 1 ? root : `${root}-${attempt}`;
    const clash =
      table === 'news'
        ? await client.newsPost.findFirst({
            where: { slug: candidate, ...(excludeId ? { id: { not: excludeId } } : {}) },
            select: { id: true },
          })
        : await client.event.findFirst({
            where: { slug: candidate, ...(excludeId ? { id: { not: excludeId } } : {}) },
            select: { id: true },
          });
    if (!clash) return candidate;
  }
  return `${root}-${Date.now().toString(36)}`;
};

// ── News: public ────────────────────────────────────────────────────────────

const publishedNewsWhere = (): Prisma.NewsPostWhereInput => ({
  deletedAt: null,
  status: 'PUBLISHED',
  publishedAt: { lte: new Date() },
});

export type NewsCard = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: NewsCategory;
  featured: boolean;
  publishedAt: Date | null;
  /** The chosen picture, or a built-in photo that matches the headline. */
  cover: ResolvedImage;
};

const newsCardSelect = {
  id: true,
  slug: true,
  title: true,
  excerpt: true,
  category: true,
  coverImage: true,
  featured: true,
  publishedAt: true,
} as const;

type CoverSource = { slug: string; title: string; category: string; coverImage: string | null };

const autoCoverRef = (post: CoverSource) => builtinRef(autoNewsPhoto(post));
const chosenCoverRef = (post: CoverSource) =>
  post.coverImage && parseImageRef(post.coverImage) ? post.coverImage : null;

/**
 * Resolves each story's cover in one go. A chosen media-library picture that
 * has since been deleted falls back to the matching built-in photo, so a
 * story never shows a broken image.
 */
export const withCovers = async <T extends CoverSource>(
  posts: T[],
): Promise<(Omit<T, 'coverImage'> & { cover: ResolvedImage })[]> => {
  const images = await resolveImages(
    posts.flatMap((post) => [chosenCoverRef(post), autoCoverRef(post)].filter(Boolean)),
  );
  return posts.map(({ coverImage, ...rest }) => {
    const source = { ...rest, coverImage } as T;
    const chosen = chosenCoverRef(source);
    const cover = (chosen ? images.get(chosen) : undefined) ?? images.get(autoCoverRef(source));
    if (!cover) throw new Error(`No cover photo for news story ${source.slug}`);
    return { ...rest, cover };
  });
};

/** A cover choice must still exist: built-in keys are known, media must be in the library. */
const checkedCover = async (ref: string): Promise<string | null> => {
  if (!ref) return null;
  const parsed = parseImageRef(ref);
  if (!parsed) {
    throw new ValidationError([{ path: 'coverImage', message: 'Choose the cover photo again.' }]);
  }
  if (parsed.kind === 'media' && !(await findMediaByIds([parsed.id])).has(parsed.id)) {
    throw new ValidationError([
      {
        path: 'coverImage',
        message: 'That picture is no longer in the media library. Choose another.',
      },
    ]);
  }
  return ref;
};

export const listPublishedNews = async (filters: {
  category?: NewsCategory | undefined;
  page: number;
  pageSize: number;
}): Promise<Paginated<NewsCard>> => {
  const where: Prisma.NewsPostWhereInput = {
    ...publishedNewsWhere(),
    ...(filters.category ? { category: filters.category } : {}),
  };
  const [total, items] = await Promise.all([
    db.newsPost.count({ where }),
    db.newsPost.findMany({
      where,
      orderBy: [{ publishedAt: 'desc' }],
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
      select: newsCardSelect,
    }),
  ]);
  return { total, items: await withCovers(items), page: filters.page, pageSize: filters.pageSize };
};

export const latestNews = async (take = 3): Promise<NewsCard[]> =>
  withCovers(
    await db.newsPost.findMany({
      where: publishedNewsWhere(),
      orderBy: [{ featured: 'desc' }, { publishedAt: 'desc' }],
      take,
      select: newsCardSelect,
    }),
  );

export const getPublishedNews = async (slug: string) => {
  const post = await db.newsPost.findFirst({
    where: { ...publishedNewsWhere(), slug },
    include: { author: { select: { firstName: true, lastName: true, jobTitle: true } } },
  });
  if (!post) return null;
  const related = await db.newsPost.findMany({
    where: { ...publishedNewsWhere(), id: { not: post.id }, category: post.category },
    orderBy: { publishedAt: 'desc' },
    take: 2,
    select: newsCardSelect,
  });
  const [[withCover], relatedCards] = await Promise.all([withCovers([post]), withCovers(related)]);
  return { post, cover: withCover?.cover ?? null, related: relatedCards };
};

// ── News: staff ─────────────────────────────────────────────────────────────

export const listAllNews = async (actor: ServiceActor) => {
  assertCan(actor, 'news.read');
  return db.newsPost.findMany({
    where: { deletedAt: null },
    orderBy: [{ updatedAt: 'desc' }],
    select: {
      ...newsCardSelect,
      status: true,
      updatedAt: true,
      author: { select: { firstName: true, lastName: true } },
    },
  });
};

export const getNewsForEdit = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'news.read');
  const post = await db.newsPost.findFirst({ where: { id, deletedAt: null } });
  if (!post) throw new NotFoundError('News post');
  return post;
};

const newsSnapshot = (post: {
  title: string;
  excerpt: string;
  category: string;
  coverImage: string | null;
  featured: boolean;
  status: string;
  body: string;
}) => ({
  title: post.title,
  excerpt: post.excerpt,
  category: post.category,
  coverImage: post.coverImage,
  featured: post.featured,
  status: post.status,
  bodyLength: post.body.length,
});

export const createNews = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'news.create');
  const data = parseWith(newsSchema, input);
  if (data.publish) assertCan(actor, 'news.publish');
  const coverImage = await checkedCover(data.coverImage);

  return db.$transaction(async (tx) => {
    const post = await tx.newsPost.create({
      data: {
        slug: await uniqueSlug(tx, data.title, 'news'),
        title: data.title,
        excerpt: data.excerpt,
        body: data.body,
        category: data.category,
        coverImage,
        featured: data.featured,
        status: data.publish ? 'PUBLISHED' : 'DRAFT',
        publishedAt: data.publish ? new Date() : null,
        authorId: actor.id,
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'CREATE',
        entityType: 'NewsPost',
        entityId: post.id,
        entityLabel: post.title,
        after: newsSnapshot(post),
        ...auditContextFor(actor),
      },
      tx,
    );
    return post;
  });
};

export const updateNews = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'news.update');
  const data = parseWith(newsSchema, input);
  const coverImage = await checkedCover(data.coverImage);

  return db.$transaction(async (tx) => {
    const existing = await tx.newsPost.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundError('News post');

    const wantsPublished = data.publish;
    const isPublished = existing.status === 'PUBLISHED';
    if (wantsPublished !== isPublished) assertCan(actor, 'news.publish');

    const updated = await tx.newsPost.update({
      where: { id },
      data: {
        title: data.title,
        // The slug stays stable once published so shared links keep working.
        slug: isPublished ? existing.slug : await uniqueSlug(tx, data.title, 'news', id),
        excerpt: data.excerpt,
        body: data.body,
        category: data.category,
        coverImage,
        featured: data.featured,
        status: wantsPublished ? 'PUBLISHED' : 'DRAFT',
        publishedAt: wantsPublished ? (existing.publishedAt ?? new Date()) : null,
      },
    });

    const diff = diffSnapshots(newsSnapshot(existing), newsSnapshot(updated));
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action:
          wantsPublished !== isPublished ? (wantsPublished ? 'PUBLISH' : 'UNPUBLISH') : 'UPDATE',
        entityType: 'NewsPost',
        entityId: id,
        entityLabel: updated.title,
        before: diff.before,
        after: diff.after,
        ...auditContextFor(actor),
      },
      tx,
    );
    return updated;
  });
};

export const archiveNews = async (actor: ServiceActor, id: string): Promise<void> => {
  assertCan(actor, 'news.delete');
  await db.$transaction(async (tx) => {
    const existing = await tx.newsPost.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundError('News post');
    await tx.newsPost.update({ where: { id }, data: { deletedAt: new Date() } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'NewsPost',
        entityId: id,
        entityLabel: existing.title,
        before: newsSnapshot(existing),
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

// ── Events ──────────────────────────────────────────────────────────────────

export type EventItem = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  location: string;
  category: EventCategory;
  startsAt: Date;
  endsAt: Date | null;
  allDay: boolean;
};

const eventSelect = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  location: true,
  category: true,
  startsAt: true,
  endsAt: true,
  allDay: true,
} as const;

/** Events that have not finished yet. An event in progress still counts. */
export const upcomingEvents = async (take = 6): Promise<EventItem[]> => {
  const now = new Date();
  return db.event.findMany({
    where: {
      deletedAt: null,
      isPublished: true,
      OR: [{ startsAt: { gte: now } }, { endsAt: { gte: now } }],
    },
    orderBy: { startsAt: 'asc' },
    take,
    select: eventSelect,
  });
};

export const pastEvents = async (take = 6): Promise<EventItem[]> => {
  const now = new Date();
  return db.event.findMany({
    where: {
      deletedAt: null,
      isPublished: true,
      startsAt: { lt: now },
      OR: [{ endsAt: null }, { endsAt: { lt: now } }],
    },
    orderBy: { startsAt: 'desc' },
    take,
    select: eventSelect,
  });
};

export const listAllEvents = async (actor: ServiceActor) => {
  assertCan(actor, 'event.read');
  return db.event.findMany({
    where: { deletedAt: null },
    orderBy: { startsAt: 'desc' },
    select: { ...eventSelect, isPublished: true },
  });
};

export const getEventForEdit = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'event.read');
  const event = await db.event.findFirst({ where: { id, deletedAt: null } });
  if (!event) throw new NotFoundError('Event');
  return event;
};

const eventSnapshot = (event: {
  title: string;
  summary: string;
  location: string;
  category: string;
  startsAt: Date;
  endsAt: Date | null;
  allDay: boolean;
  isPublished: boolean;
}) => ({
  title: event.title,
  summary: event.summary,
  location: event.location,
  category: event.category,
  startsAt: event.startsAt.toISOString(),
  endsAt: event.endsAt?.toISOString() ?? null,
  allDay: event.allDay,
  isPublished: event.isPublished,
});

const eventData = (data: ReturnType<typeof eventSchema.parse>) => ({
  title: data.title,
  summary: data.summary,
  location: data.location,
  category: data.category,
  startsAt: lagosLocalToDate(data.startsAt),
  endsAt: data.endsAt ? lagosLocalToDate(data.endsAt) : null,
  allDay: data.allDay,
  isPublished: data.isPublished,
});

export const createEvent = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'event.create');
  const data = parseWith(eventSchema, input);
  return db.$transaction(async (tx) => {
    const event = await tx.event.create({
      data: {
        ...eventData(data),
        slug: await uniqueSlug(tx, data.title, 'event'),
        createdById: actor.id,
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'CREATE',
        entityType: 'Event',
        entityId: event.id,
        entityLabel: event.title,
        after: eventSnapshot(event),
        ...auditContextFor(actor),
      },
      tx,
    );
    return event;
  });
};

export const updateEvent = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'event.update');
  const data = parseWith(eventSchema, input);
  return db.$transaction(async (tx) => {
    const existing = await tx.event.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundError('Event');
    const updated = await tx.event.update({ where: { id }, data: eventData(data) });
    const diff = diffSnapshots(eventSnapshot(existing), eventSnapshot(updated));
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'Event',
        entityId: id,
        entityLabel: updated.title,
        before: diff.before,
        after: diff.after,
        ...auditContextFor(actor),
      },
      tx,
    );
    return updated;
  });
};

export const deleteEvent = async (actor: ServiceActor, id: string): Promise<void> => {
  assertCan(actor, 'event.delete');
  await db.$transaction(async (tx) => {
    const existing = await tx.event.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundError('Event');
    await tx.event.update({ where: { id }, data: { deletedAt: new Date() } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'Event',
        entityId: id,
        entityLabel: existing.title,
        before: eventSnapshot(existing),
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};
