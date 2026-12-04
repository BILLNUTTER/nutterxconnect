import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  getGetSupportConfigQueryKey,
  setBaseUrl,
  useGetSupportConfig,
  useInitiateSupportPayment,
} from "@workspace/api-client-react";
import { Heart, LoaderCircle, LockKeyhole, Smartphone } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";

setBaseUrl(import.meta.env.VITE_API_BASE_URL?.trim() || null);

function makeSupportFormSchema(maxAmountKes: number) {
  return z.object({
    phone: z
      .string()
      .trim()
      .min(9, "Enter a Kenyan mobile number.")
      .max(20, "Enter a Kenyan mobile number."),
    amount: z
      .string()
      .trim()
      .regex(/^\d+$/, "Enter a whole amount in KSh.")
      .refine((value) => Number(value) >= 1, "The minimum support amount is KSh 1.")
      .refine(
        (value) => Number(value) <= maxAmountKes,
        `The maximum support amount is KSh ${maxAmountKes.toLocaleString()}.`,
      ),
  });
}

function supportErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("HTTP 429")) {
    return "Please wait a minute before requesting another prompt for this number.";
  }
  if (message.includes("HTTP 400")) {
    return "Check the phone number and amount, then try again.";
  }
  return "We could not send the M-Pesa prompt. Please try again later.";
}

export function SupportNutterx() {
  const [formOpen, setFormOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const supportConfig = useGetSupportConfig({
    query: { queryKey: getGetSupportConfigQueryKey(), retry: false, staleTime: 60_000 },
  });
  const maxAmountKes = supportConfig.data?.maxAmountKes ?? 1;
  const schema = useMemo(() => makeSupportFormSchema(maxAmountKes), [maxAmountKes]);
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { phone: "", amount: "" },
  });
  const supportPayment = useInitiateSupportPayment({
    mutation: {
      onSuccess: (response) => {
        setFeedback({ kind: "success", message: response.message });
        form.reset({ phone: "", amount: "" });
      },
      onError: (error) => {
        setFeedback({ kind: "error", message: supportErrorMessage(error) });
      },
    },
  });

  const onSubmit = (values: z.infer<typeof schema>) => {
    setFeedback(null);
    supportPayment.mutate({ data: { phone: values.phone, amount: Number(values.amount) } });
  };

  return (
    <section className="support-card" aria-labelledby="support-nutterx-title">
      <div className="support-card-copy">
        <span className="support-kicker"><Heart size={14} /> COMMUNITY SUPPORT</span>
        <h3 id="support-nutterx-title">Support NutterX</h3>
        <p>
          {supportConfig.data
            ? `Choose an amount up to KSh ${supportConfig.data.maxAmountKes.toLocaleString()}. Paylor will send a secure M-Pesa prompt to your phone.`
            : "Send a contribution through a secure M-Pesa prompt to your phone."}
        </p>
      </div>

      <div className="support-card-action">
        {supportConfig.isLoading && (
          <p className="support-config-message" role="status">
            <LoaderCircle size={15} className="support-spinner" /> Checking support payments…
          </p>
        )}
        {supportConfig.isError && (
          <p className="support-config-message" role="status">
            Support checkout is temporarily unavailable.
          </p>
        )}
        {supportConfig.data && (
          <button
            className="button button-primary support-open-button"
            type="button"
            aria-expanded={formOpen}
            aria-controls="support-payment-form"
            data-testid="button-support-nutterx"
            onClick={() => {
              setFeedback(null);
              setFormOpen((open) => !open);
            }}
          >
            <Heart size={16} /> {formOpen ? "Close support form" : "Support NUTTERX"}
          </button>
        )}
      </div>

      {formOpen && supportConfig.data && (
        <div className="support-form-panel" id="support-payment-form">
          <Form {...form}>
            <form className="support-form" onSubmit={form.handleSubmit(onSubmit)}>
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem className="support-field">
                    <FormLabel>M-Pesa phone number</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="07XX XXX XXX or +2547XX XXX XXX"
                        data-testid="input-support-phone"
                      />
                    </FormControl>
                    <FormDescription>Use a Kenyan M-Pesa number.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem className="support-field">
                    <FormLabel>Amount in KSh</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={supportConfig.data.maxAmountKes}
                        step={1}
                        placeholder="Enter an amount"
                        data-testid="input-support-amount"
                      />
                    </FormControl>
                    <FormDescription>
                      KSh 1 to KSh {supportConfig.data.maxAmountKes.toLocaleString()}.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="support-form-actions">
                <button
                  className="button button-primary"
                  type="submit"
                  disabled={supportPayment.isPending}
                  data-testid="button-send-mpesa-prompt"
                >
                  {supportPayment.isPending ? (
                    <><LoaderCircle size={16} className="support-spinner" /> Sending prompt…</>
                  ) : (
                    <>Send M-Pesa prompt <Smartphone size={16} /></>
                  )}
                </button>
                <p><LockKeyhole size={13} /> Enter your M-Pesa PIN only on your phone.</p>
              </div>
            </form>
          </Form>
          {feedback && (
            <p
              className={`support-feedback ${feedback.kind}`}
              role={feedback.kind === "error" ? "alert" : "status"}
              data-testid={`status-support-payment-${feedback.kind}`}
            >
              {feedback.message}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
