import {
  Button,
  Card,
  CardContent,
  Field,
  Input,
  Textarea,
} from "@cloudflare-starter/ui";
import { CheckCircle2, Send } from "lucide-react";
import { useRef, useState } from "react";
import { trpc } from "@/lib/trpc/client";

type Attachment = {
  contentType: "image/png" | "image/jpeg" | "image/webp";
  base64: string;
};

export function FeedbackPage() {
  const [message, setMessage] = useState("");
  const [image, setImage] = useState<Attachment>();
  const [reading, setReading] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [fileError, setFileError] = useState("");
  const chooser = useRef<HTMLInputElement>(null);

  function select(file?: File) {
    setImage(undefined);
    setError("");
    setFileError("");
    if (!file) return;
    const contentType = file.type;
    if (
      (contentType !== "image/png" &&
        contentType !== "image/jpeg" &&
        contentType !== "image/webp") ||
      !file.size ||
      file.size > 1024 * 1024
    ) {
      setFileError(
        "Choose a PNG, JPEG or WebP up to 1 MB, or remove the file."
      );
      return;
    }
    setReading(true);
    const reader = new FileReader();
    reader.onloadend = () => {
      setReading(false);
      if (typeof reader.result !== "string")
        setFileError(
          "Couldn’t read this file. Select another one or remove it."
        );
      else
        setImage({
          contentType,
          base64: reader.result.slice(reader.result.indexOf(",") + 1),
        });
    };
    reader.readAsDataURL(file);
  }
  async function send() {
    if (!message.trim() || fileError || reading || sending) return;
    setSending(true);
    setError("");
    try {
      await trpc.feedback.send.mutate({ message, screenshot: image });
      setMessage("");
      setImage(undefined);
      setSent(true);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Couldn’t send feedback. Try again."
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-fg">Send feedback</h1>
        <p className="text-sm text-fg-muted">
          Share an idea or tell us what went wrong. Your message goes to the app
          admins with your name and account ID.
        </p>
      </header>
      <Card>
        <CardContent className="pt-0">
          {sent ? (
            <div className="flex flex-col items-start gap-4">
              <p
                role="status"
                className="flex items-center gap-2 font-medium text-fg"
              >
                <CheckCircle2
                  className="size-5 text-accent-text"
                  aria-hidden="true"
                />
                Thanks for your feedback.
              </p>
              <Button onClick={() => setSent(false)}>
                Send another message
              </Button>
            </div>
          ) : (
            <form
              className="flex flex-col gap-5"
              onSubmit={(event) => {
                event.preventDefault();
                void send();
              }}
            >
              <Field
                label="Your message"
                description="Leave out passwords, personal information and other sensitive details."
              >
                <Textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  required
                  rows={6}
                  maxLength={2000}
                  showCount
                  disabled={sending}
                  placeholder="What were you trying to do? What happened?"
                />
              </Field>
              <div className="space-y-3">
                <Field
                  label="Screenshot"
                  optional
                  description="PNG, JPEG or WebP up to 1 MB. Check the image for private details before sending."
                  error={fileError}
                >
                  <Input
                    ref={chooser}
                    type="file"
                    className="h-auto cursor-pointer py-2 file:mr-3 file:cursor-pointer file:rounded-md file:bg-hover file:px-3 file:py-1 file:text-sm file:font-medium file:text-fg"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={sending || reading}
                    onChange={(event) => select(event.target.files?.[0])}
                  />
                </Field>
                {image && (
                  <img
                    alt="Screenshot preview"
                    className="max-h-64 max-w-full rounded-md border border-line object-contain"
                    src={`data:${image.contentType};base64,${image.base64}`}
                  />
                )}
                {(image || fileError) && (
                  <Button
                    size="sm"
                    type="button"
                    disabled={sending}
                    onClick={() => {
                      if (chooser.current) chooser.current.value = "";
                      select();
                      chooser.current?.focus();
                    }}
                  >
                    Remove screenshot
                  </Button>
                )}
              </div>
              {error && (
                <p role="alert" className="text-sm text-danger">
                  {error}
                </p>
              )}
              <Button
                className="self-end"
                icon={<Send />}
                variant="primary"
                loading={sending}
                type="submit"
                disabled={!message.trim() || !!fileError || reading}
              >
                Send feedback
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
