import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, mocked, userEvent, waitFor, within } from "storybook/test";

import { Card } from "../card";
import { NoteEditor } from "./note-editor";

/** The form that writes or edits a note in the placeholder Notes app. */
const meta = {
  title: "Patterns/Notes/NoteEditor",
  component: NoteEditor,
  tags: ["autodocs"],
  args: { onSave: fn(async () => {}), onCancel: fn() },
  render: (args) => (
    <Card className="max-w-xl">
      <NoteEditor {...args} />
    </Card>
  ),
} satisfies Meta<typeof NoteEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A new note. */
export const NewNote: Story = { args: { submitLabel: "Create note" } };

/** A form the user just opened (New note) puts the cursor in Title. */
export const FocusesTitle: Story = {
  args: { submitLabel: "Create note", autoFocus: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByLabelText("Title")).toHaveFocus());
  },
};

/** Editing an existing note. */
export const Editing: Story = {
  args: {
    defaultValue: {
      title: "Q3 launch checklist",
      body: "Freeze the pricing page\nRun the restore drill on the D1 backup",
    },
  },
};

/** Saving sends the trimmed title and the body. */
export const SaveSends: Story = {
  args: { submitLabel: "Create note" },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText("Title"), "  Support macros ");
    await userEvent.type(canvas.getByLabelText(/Note/), "Refunds");
    await userEvent.click(canvas.getByRole("button", { name: "Create note" }));
    await expect(args.onSave).toHaveBeenCalledWith({
      title: "Support macros",
      body: "Refunds",
    });
  },
};

/** A blank title is refused before anything is sent. */
export const TitleRequired: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await expect(await canvas.findByText("A note needs a title")).toBeVisible();
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

/** A failed save keeps the draft and says why (here, the plan's limit). */
export const SaveFails: Story = {
  args: {
    defaultValue: { title: "One too many", body: "" },
    onSave: fn(async () => {
      throw new Error("The free plan allows 50 notes");
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "allows 50 notes"
    );
    await expect(canvas.getByLabelText("Title")).toHaveValue("One too many");
  },
};

/** A pending save cannot discard later edits. On failure the draft is editable again. */
export const PendingSave: Story = {
  args: { defaultValue: { title: "Weekly report", body: "Draft summary" } },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    const title = canvas.getByLabelText("Title");
    const body = canvas.getByLabelText(/Note/);
    const cancel = canvas.getByRole("button", { name: "Cancel" });
    const save = canvas.getByRole("button", { name: "Save" });
    let failSave!: () => void;
    mocked(args.onSave).mockImplementationOnce(
      () =>
        new Promise<void>((_, reject) => {
          failSave = () => reject(new Error("Could not save your note"));
        })
    );

    await userEvent.click(save);
    await expect(args.onSave).toHaveBeenCalledOnce();
    await expect(title).toHaveAttribute("readonly");
    await expect(body).toHaveAttribute("readonly");
    await expect(cancel).toBeDisabled();
    await expect(save).toBeDisabled();
    await expect(save).toHaveAttribute("aria-busy", "true");

    failSave();
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "Could not save your note"
    );
    await expect(title).not.toHaveAttribute("readonly");
    await expect(body).not.toHaveAttribute("readonly");
    await expect(cancel).toBeEnabled();
    await expect(save).toBeEnabled();
    await expect(title).toHaveValue("Weekly report");
    await expect(body).toHaveValue("Draft summary");
    await userEvent.type(body, " updated");
    await userEvent.click(save);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenLastCalledWith({
        title: "Weekly report",
        body: "Draft summary updated",
      })
    );
    await expect(canvas.queryByRole("alert")).not.toBeInTheDocument();
  },
};

/** Focus can reach the body before the first post-paint callback runs. */
export const KeepsEarlyBodyFocus: Story = {
  args: { autoFocus: true },
  render: (args) => (
    <div
      ref={(node) => {
        node?.querySelector("textarea")?.focus();
      }}
    >
      <NoteEditor {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const body = within(canvasElement).getByRole("textbox", { name: /^Note/ });
    await new Promise<void>((done) =>
      requestAnimationFrame(() => requestAnimationFrame(() => done()))
    );
    await expect(body).toHaveFocus();
  },
};
