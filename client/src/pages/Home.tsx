import { useState } from "react";
import { Signal, Wifi } from "lucide-react";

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

export default function Home() {
  const [active, setActive] = useState<Category>("Daily");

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
              <button className="mt-4 w-full rounded-md bg-blue-600 py-2 text-sm font-medium text-white transition hover:bg-blue-700">
                Buy
              </button>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
