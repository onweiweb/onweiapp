import { filterOneOf, filterText } from "@onwei/core";
import { prisma } from "@onwei/database";
import { requirePageSession } from "../../_lib/requirePageSession";
import { ArticlesEditor } from "../../_components/ArticlesEditor";
import {
  AdminFilterBar,
  FilterCount,
  FilterSearch,
  FilterSelect,
  PageHeader,
} from "../../_components/ui";

export default async function BlogPostsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  await requirePageSession("content:manage");
  const params = await searchParams;
  const query = filterText(params.q);
  const status = filterOneOf(params.status, ["live", "draft"]);
  const active = Boolean(query || status);

  // Unlike the other content types, this one intentionally includes drafts
  // (isPublished: false), staff need to manage unpublished posts too.
  const articles = await prisma.article.findMany({
    where: {
      ...(status ? { isPublished: status === "live" } : {}),
      ...(query
        ? {
            OR: [
              { title: { contains: query, mode: "insensitive" } },
              { slug: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      excerpt: true,
      bodyHtml: true,
      coverImageUrl: true,
      isPublished: true,
    },
  });

  return (
    <main className="flex flex-col gap-5">
      <PageHeader
        title="Blog posts"
        description="Posts show on the Blogs page, on each post's own page and in the homepage's From the Playbook row. Drafts stay hidden until you publish."
      />
      <AdminFilterBar pathname="/content/blog" active={active}>
        <FilterSearch label="Title or page address" defaultValue={query} />
        <FilterSelect
          label="Status"
          name="status"
          allLabel="Live and drafts"
          defaultValue={status}
          options={[
            { value: "live", label: "Live" },
            { value: "draft", label: "Draft" },
          ]}
        />
      </AdminFilterBar>
      {active ? <FilterCount total={articles.length} noun="posts" /> : null}
      <ArticlesEditor items={articles} />
    </main>
  );
}
