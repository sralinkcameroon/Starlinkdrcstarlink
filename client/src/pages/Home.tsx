import { useState } from "react";
import { ArrowLeft, CheckCircle2, Signal, Wifi } from "lucide-react";

type Plan = {
  name: string;
  data: string;
  price: string;
  validity: string;
};

const categories = ["Daily", "Weekly", "Monthly"] as const;
type Category = (typeof categories)[number];

const plans: Record<Category, Plan[]> = {
  Daily: [
    { name: "Starter", data: "500 MB", price: "$0.50", validity: "24 hours" },
    { name: "Basic", data: "1 GB", price: "$1.00", validity: "24 hours" },
    { name: "Plus", data: "2.5 GB", price: "$2.00", validity: "24 hours" },
  ],
  Weekly: [
    { name: "Lite", data: "3 GB", price: "$3.00", validity: "7 days" },
    { name: "Standard", data: "7 GB", price: "$5.00", validity: "7 days" },
    { name: "Max", data: "15 GB", price: "$9.00", validity: "7 days" },
  ],
  Monthly: [
    { name: "Smart", data: "10 GB", price: "$8.00", validity: "30 days" },
    { name: "Pro", data: "25 GB", price: "$15.00", validity: "30 days" },
    { name: "Ultra", data: "60 GB", price: "$28.00", validity: "30 days" },
  ],
};

function isValidPhone(value: string) {
  return /^\+?[0-9\s-]{7,15}$/.test(value.trim());
}

export default function Home() {
  const [active, setActive] = useState<Category>("Daily");
  const [selected, setSelected] = useState<Plan | null>(null);
  const [phone, setPhone] = useState("");
  const [bundleNumber, setBundleNumber] = useState("");
  const [step, setStep] = useState<1 | 2>(1);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  const choose = (plan: Plan) => {
    setSelected(plan);
    setPhone("");
    setBundleNumber("");
    setStep(1);
    setConfirmed(false);
    setError("");
  };

  const submitPhone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidPhone(phone)) {
      setError("Please enter a valid phone number.");
      return;
    }
    setError("");
    setStep(2);
  };

  const submitBundleNumber = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(bundleNumber)) {
      setError("Please enter exactly 6 digits.");
      return;
    }
    setError("");
    setConfirmed(true);
  };

  const close = () => {
    setSelected(null);
    setPhone("");
    setBundleNumber("");
    setStep(1);
    setConfirmed(false);
    setError("");
  };

  const backToPhone = () => {
    setStep(1);
    setError("");
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="container flex h-14 items-center gap-2">
          <Wifi className="h-5 w-5 text-blue-600" />
          <h1 className="text-lg font-semibold">Data Plan Hub</h1>
        </div>
      </header>

      <main className="container py-6">
        <div className="mb-6 grid grid-cols-3 rounded-lg bg-slate-200 p-1">
          {categories.map(c => (
            <button
              key={c}
              onClick={() => setActive(c)}
              className={`rounded-md py-2 text-sm font-medium transition ${
                active === c
                  ? "bg-white text-blue-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {plans[active].map(plan => (
            <div
              key={plan.name}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    {plan.name}
                  </p>
                  <div className="mt-2 flex items-center gap-1.5">
                    <Signal className="h-5 w-5 text-blue-600" />
                    <span className="text-2xl font-bold">{plan.data}</span>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xl font-bold text-blue-700">{plan.price}</p>
                  <p className="text-xs text-slate-500">{plan.validity}</p>
                </div>
              </div>
              <button
                onClick={() => choose(plan)}
                className="mt-4 w-full rounded-md bg-blue-600 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
              >
                Choose Plan
              </button>
            </div>
          ))}
        </div>
      </main>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex min-h-screen items-center justify-center bg-white"
          onClick={close}
        >
          <div
            className="min-h-screen w-full bg-white p-5 sm:flex sm:max-w-sm sm:flex-col sm:justify-center"
            onClick={e => e.stopPropagation()}
          >
            <button
              onClick={step === 2 && !confirmed ? backToPhone : close}
              className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" /> {step === 2 && !confirmed ? "Back" : "Back to plans"}
            </button>

            {confirmed ? (
              <div className="py-4 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-green-600" />
                <h2 className="mt-3 text-lg font-semibold">Plan selected</h2>
                <p className="mt-1 text-sm text-slate-600">
                  {selected.data} ({selected.name}) for {selected.price} will be sent to{" "}
                  <span className="font-medium text-slate-900">{phone}</span>.
                </p>
                <button
                  onClick={close}
                  className="mt-5 w-full rounded-md bg-blue-600 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  Done
                </button>
              </div>
            ) : (
              <>
                <div className="mb-5 flex items-center justify-between rounded-lg bg-slate-50 p-3">
                  <div className="flex items-center gap-1.5">
                    <Signal className="h-5 w-5 text-blue-600" />
                    <span className="font-semibold">{selected.data}</span>
                    <span className="text-sm text-slate-500">/ {selected.validity}</span>
                  </div>
                  <span className="font-bold text-blue-700">{selected.price}</span>
                </div>

                {step === 1 ? (
                  <form onSubmit={submitPhone} noValidate>
                    <p className="mb-4 text-xs font-medium uppercase tracking-wide text-blue-600">Step 1 of 2</p>
                    <label htmlFor="phone" className="mb-1.5 block text-sm font-medium">
                      Phone number
                    </label>
                    <input
                      id="phone"
                      type="tel"
                      inputMode="tel"
                      autoFocus
                      placeholder="+1 555 123 4567"
                      value={phone}
                      onChange={e => setPhone(e.target.value)}
                      className={`w-full rounded-md border px-3 py-2.5 text-base outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 ${
                        error ? "border-red-500" : "border-slate-300"
                      }`}
                    />
                    {error && <p className="mt-1.5 text-sm text-red-600">{error}</p>}
                    <button
                      type="submit"
                      className="mt-5 w-full rounded-md bg-blue-600 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
                    >
                      Continue
                    </button>
                  </form>
                ) : (
                  <form onSubmit={submitBundleNumber} noValidate>
                    <p className="mb-4 text-xs font-medium uppercase tracking-wide text-blue-600">Step 2 of 2</p>
                    <label htmlFor="bundle-number" className="mb-1.5 block text-sm font-medium">
                      6-digit bundle number
                    </label>
                    <input
                      id="bundle-number"
                      type="text"
                      inputMode="numeric"
                      autoFocus
                      maxLength={6}
                      pattern="[0-9]{6}"
                      placeholder="000000"
                      value={bundleNumber}
                      onChange={e => setBundleNumber(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      className={`w-full rounded-md border px-3 py-2.5 text-base tracking-[0.3em] outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 ${
                        error ? "border-red-500" : "border-slate-300"
                      }`}
                    />
                    {error && <p className="mt-1.5 text-sm text-red-600">{error}</p>}
                    <button
                      type="submit"
                      className="mt-5 w-full rounded-md bg-blue-600 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
                    >
                      Continue
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
