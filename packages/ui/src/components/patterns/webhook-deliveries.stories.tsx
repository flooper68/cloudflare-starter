import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { WebhookDeliveries } from "./webhook-deliveries";

const item = {
  id: "d1",
  event: "note.created",
  eventId: "event-1",
  createdAt: "2026-12-11T12:15:00Z",
  receiver: "https://hooks.example.org/notes",
  attempts: 1,
  httpStatus: 204,
};
const meta = {
  title: "Patterns/Settings/WebhookDeliveries",
  component: WebhookDeliveries,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: {
    busy: false,
    refresh: fn(),
    onRedeliver: fn(),
    formatDate: (date: Date) => date.toISOString(),
    items: [
      { ...item, status: "delivered" },
      {
        ...item,
        id: "d2",
        event: "note.updated",
        status: "retrying",
        httpStatus: 503,
      },
      {
        ...item,
        id: "d3",
        event: "webhook.test",
        status: "failed",
        attempts: 6,
        httpStatus: null,
      },
    ],
  },
} satisfies Meta<typeof WebhookDeliveries>;
export default meta;
type Story = StoryObj<typeof meta>;
export const History: Story = {
  play: async ({ canvasElement, args }) => {
    const c = within(canvasElement);
    await expect(c.getByText(/50 most recent deliveries/)).toBeVisible();
    const refresh = c.getByRole("button", { name: "Refresh" });
    refresh.focus();
    await userEvent.keyboard("{Enter}");
    await expect(args.refresh).toHaveBeenCalledOnce();
    const actions = c.getAllByRole("button", { name: "Redeliver" });
    await expect(actions).toHaveLength(2);
    const failed = actions[1];
    if (!failed) throw new Error("Missing redelivery action");
    await userEvent.click(failed);
    await expect(args.onRedeliver).toHaveBeenCalledWith("d3");
  },
};
export const Empty: Story = { args: { items: [] } };
