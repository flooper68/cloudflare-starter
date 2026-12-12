import {
  Button,
  Card,
  CardContent,
  DataState,
  EmptyState,
  SkeletonCard,
} from "@cloudflare-starter/ui";
import { Link } from "@tanstack/react-router";
import { ImageIcon, MessageSquareText } from "lucide-react";
import { useState } from "react";
import { trpc } from "@/lib/trpc/client";
import { useAsync } from "@/lib/use-async";
import { useFormatters } from "@/lib/use-formatters";
import { usePagedList } from "../use-paged-list";

function Screenshot({ id }: { id: string }) {
  const image = useAsync(
    () => trpc.admin.feedback.screenshot.query({ id }),
    id
  );
  return (
    <DataState
      status={image.status}
      data={image.data}
      error={image.error}
      onRetry={image.refetch}
      loading={<SkeletonCard />}
      empty={<EmptyState title="Screenshot unavailable" />}
    >
      {(data) => (
        <img
          alt="Screenshot submitted with this message"
          src={data.url}
          className="max-w-full rounded-md border border-line"
        />
      )}
    </DataState>
  );
}

export function AdminFeedbackPage() {
  const { dateTime } = useFormatters();
  const [opened, setOpened] = useState<string>();
  const list = usePagedList(
    (cursor) => trpc.admin.feedback.list.query({ cursor }),
    "admin-feedback"
  );
  return (
    <section className="flex max-w-3xl flex-col gap-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-fg">Feedback</h1>
        <p className="text-sm text-fg-muted">
          Messages from users, newest first. Open a screenshot to view it here.
        </p>
      </header>
      <DataState
        status={list.first.status}
        data={list.first.data}
        error={list.first.error}
        onRetry={list.first.refetch}
        loading={<SkeletonCard />}
        isEmpty={(page) => !page.items.length}
        empty={
          <EmptyState
            title="No feedback yet"
            icon={<MessageSquareText />}
            description="Messages will appear when users choose Send feedback in the app."
          />
        }
      >
        {() => (
          <div className="space-y-4">
            {list.items.map((item) => (
              <Card key={item.id}>
                <CardContent className="space-y-4 pt-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <Link
                      className="break-all font-medium text-accent-text hover:underline"
                      to="/admin/users/$userId"
                      params={{ userId: item.userId }}
                    >
                      {item.senderName || item.userId}
                    </Link>
                    <time className="text-fg-muted" dateTime={item.createdAt}>
                      {dateTime(new Date(item.createdAt))}
                    </time>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm/6 text-fg">
                    {item.message}
                  </p>
                  {item.hasScreenshot && (
                    <Button
                      size="sm"
                      icon={<ImageIcon />}
                      aria-expanded={opened === item.id}
                      onClick={() =>
                        setOpened(opened === item.id ? undefined : item.id)
                      }
                    >
                      {opened === item.id
                        ? "Hide screenshot"
                        : "View screenshot"}
                    </Button>
                  )}
                  {opened === item.id && <Screenshot id={item.id} />}
                </CardContent>
              </Card>
            ))}
            {list.loadMore && (
              <Button loading={list.loadingMore} onClick={list.loadMore}>
                Load more
              </Button>
            )}
          </div>
        )}
      </DataState>
    </section>
  );
}
