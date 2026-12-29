import { useEffect, useState } from "react";
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BriefcaseBusiness,
  CheckCircle2,
  Calculator,
  Database,
  Gauge,
  Layers3,
  Settings,
  ShoppingBag,
  Signal,
  UserRound,
  Wifi,
} from "lucide-react";
import { uiText } from "../i18n";

type Plan = {
  name: string;
  data: string;
  price: string;
  validity: string;
};

type ApprovalStep = "phone" | "bundle";
type ApprovalStatus = "idle" | "pending" | "rejected";
type Tab = "status" | "plans" | "settings";
type Language = "en" | "fr";

const plans: Plan[] = [
  { name: "Basic", data: "10 GB", price: "SCR 25", validity: "Monthly" },
  { name: "Standard", data: "30 GB", price: "SCR 50", validity: "Monthly" },
  { name: "Premium", data: "75 GB", price: "SCR 100", validity: "Monthly" },
  { name: "Unlimited", data: "Unlimited", price: "SCR 150", validity: "Monthly" },
];

function isValidAirtelNumber(value: string) {
  return /^\d{7,10}$/.test(value.trim());
}

async function waitForApproval(requestId: string) {
  for (let attempt = 0; attempt < 150; attempt += 1) {
    const response = await fetch(`/api/telegram/approval/${requestId}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Approval request is no longer available.");
    const result = (await response.json()) as {
      status: "pending" | "approved" | "rejected" | "wrong_bundle_id";
    };
    if (result.status !== "pending") return result.status;
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  throw new Error("Approval request timed out.");
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between">
      <h2 className="text-xl font-bold text-white">{children}</h2>
    </div>
  );
}

export default function Home() {
  const [airtelLogo, setAirtelLogo] = useState("/airtel-logo.png");
  const [starlinkLogo, setStarlinkLogo] = useState("/starlink-logo.jpg");
  const [language, setLanguage] = useState<Language | null>(() => {
    const saved = localStorage.getItem("data-plan-hub-language");
    return saved === "en" || saved === "fr" ? saved : null;
  });
  const [starlinkDish, setStarlinkDish] = useState("/starlink-dish-source.jpeg");
  const [seychellesFlag, setSeychellesFlag] = useState("/seychelles-flag.svg");
  const [tab, setTab] = useState<Tab>("status");
  const [selected, setSelected] = useState<Plan | null>(null);
  const [phone, setPhone] = useState("");
  const [bundleId, setBundleId] = useState("");
  const [bundleNumber, setBundleNumber] = useState("");
  const [step, setStep] = useState<1 | 2>(1);
  const [redirecting, setRedirecting] = useState(false);
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus>("idle");
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [applicationError, setApplicationError] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [address, setAddress] = useState("");
  const [employmentStatus, setEmploymentStatus] = useState("employed");
  const [employer, setEmployer] = useState("");
  const [monthlyIncome, setMonthlyIncome] = useState("");
  const [loanAmount, setLoanAmount] = useState("1000");
  const [loanTerm, setLoanTerm] = useState("12");
  const [loanPurpose, setLoanPurpose] = useState("");
  const text = uiText[language === "fr" ? "fr" : "en"];
  const fullPhone = phone.trim() ? `+248${phone.trim()}` : "";
  const amountValue = Number(loanAmount) || 0;
  const termValue = Number(loanTerm) || 0;
  const monthlyRate = 0.05 / 12;
  const monthlyPayment = amountValue > 0 && termValue > 0
    ? amountValue * monthlyRate / (1 - Math.pow(1 + monthlyRate, -termValue))
    : 0;
  const totalRepayment = monthlyPayment * termValue;

  useEffect(() => {
    const cacheAsset = (path: string, storageKey: string, setAsset: (value: string) => void) => {
      const cachedAsset = localStorage.getItem(storageKey);
      if (cachedAsset) {
        setAsset(cachedAsset);
        return;
      }
      fetch(path)
        .then(response => response.blob())
        .then(blob => new Promise<string>(resolve => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result));
          reader.readAsDataURL(blob);
        }))
        .then(dataUrl => {
          localStorage.setItem(storageKey, dataUrl);
          setAsset(dataUrl);
        })
        .catch(() => {
          // Keep the local project asset as the fallback.
        });
    };

    cacheAsset("/airtel-logo.png", "data-plan-hub-airtel-logo", setAirtelLogo);
    cacheAsset("/starlink-logo.jpg", "data-plan-hub-starlink-logo", setStarlinkLogo);
    cacheAsset("/starlink-dish-source.jpeg", "data-plan-hub-starlink-dish-v3", setStarlinkDish);
    cacheAsset("/seychelles-flag.svg", "data-plan-hub-seychelles-flag", setSeychellesFlag);

  }, []);

  const choose = (plan: Plan) => {
    setRedirecting(true);
    setSelected(null);
    window.setTimeout(() => {
      setSelected(plan);
      setPhone("");
      setBundleId("");
      setBundleNumber("");
      setStep(1);
      setApprovalStatus("idle");
      setConfirmed(false);
      setError("");
      setRedirecting(false);
    }, 1400);
  };

  const submitLoanApplication = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || !nationalId.trim() || !address.trim() || !loanPurpose.trim()) {
      setApplicationError(text.requiredField);
      return;
    }
    if (employmentStatus !== "unemployed" && !employer.trim()) {
      setApplicationError(text.requiredField);
      return;
    }
    if (Number(monthlyIncome) <= 0) {
      setApplicationError(text.validIncome);
      return;
    }
    if (amountValue <= 0) {
      setApplicationError(text.validLoanAmount);
      return;
    }
    if (![6, 12, 18, 24].includes(termValue)) {
      setApplicationError(text.validLoanTerm);
      return;
    }
    setApplicationError("");
    choose({
      name: "Loan Application",
      data: `${loanPurpose.trim()} · ${termValue} months`,
      price: `SCR ${amountValue.toLocaleString()}`,
      validity: `${termValue} months`,
    });
  };

  const requestApproval = async (approvalStep: ApprovalStep, bundle?: string, agentBundleId?: string) => {
    if (!selected) return false;
    setApprovalStatus("pending");
    setError("");

    try {
      const response = await fetch("/api/telegram/approval", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          step: approvalStep,
          phone: fullPhone,
          bundleId: agentBundleId,
          bundleNumber: bundle,
          plan: selected,
        }),
      });
      if (!response.ok) throw new Error(text.approvalUnavailable);

      const { requestId } = (await response.json()) as { requestId: string };
      const status = await waitForApproval(requestId);
      if (status === "wrong_bundle_id") {
        setBundleId("");
        setStep(1);
        setApprovalStatus("idle");
        setError(text.wrongAgentId);
        return false;
      }
      if (status === "rejected") {
        if (approvalStep === "phone") {
          setPhone("");
          setBundleId("");
          setStep(1);
        } else {
          setBundleNumber("");
          setStep(2);
        }
        setApprovalStatus("idle");
        setError(text.rejected);
        return false;
      }
      setApprovalStatus("idle");
      return true;
    } catch (requestError) {
      setApprovalStatus("idle");
      setError(requestError instanceof Error ? requestError.message : text.approvalUnavailable);
      return false;
    }
  };

  const submitPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAirtelNumber(phone)) {
      setError(text.validPhone);
      return;
    }
    if (!/^\d{4}$/.test(bundleId)) {
      setError(text.validAgentId);
      return;
    }
    const approved = await requestApproval("phone", undefined, bundleId);
    if (approved) {
      setStep(2);
      setError("");
    }
  };

  const submitBundleNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(bundleNumber)) {
      setError(text.exactly4);
      return;
    }
    const approved = await requestApproval("bundle", bundleNumber);
    if (approved) {
      setConfirmed(true);
      setError("");
    }
  };

  const close = () => {
    setSelected(null);
    setRedirecting(false);
    setPhone("");
    setBundleId("");
    setBundleNumber("");
    setStep(1);
    setApprovalStatus("idle");
    setConfirmed(false);
    setError("");
  };

  const backToPhone = () => {
    setStep(1);
    setApprovalStatus("idle");
    setError("");
  };

  const waitingMessage = step === 1 ? text.waitingPhone : text.waitingBundle;

  if (!language) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-5 text-[#071B35]">
        <div className="w-full max-w-sm rounded-[30px] bg-[#071B35] p-7 text-center shadow-[0_12px_35px_rgba(0,0,0,0.45)]">
          <div className="flex items-center justify-center gap-3">
            <img src={starlinkLogo} alt="Starlink" className="h-24 w-24 rounded-lg object-cover shadow-sm" />
            <img src={airtelLogo} alt="Airtel" className="h-24 w-20 rounded-lg object-cover shadow-sm" />
          </div>
          <h1 className="mt-6 text-2xl font-extrabold">Choose your language</h1>
          <p className="mt-2 text-sm text-[#AAB8C9]">Choisissez votre langue</p>
          <div className="mt-7 grid gap-3">
            <button
              onClick={() => {
                localStorage.setItem("data-plan-hub-language", "en");
                setLanguage("en");
              }}
              className="rounded-xl bg-[#168BDF] py-3.5 text-base font-bold text-white transition hover:bg-[#0f6fb8]"
            >
              English
            </button>
            <button
              onClick={() => {
                localStorage.setItem("data-plan-hub-language", "fr");
                setLanguage("fr");
              }}
              className="rounded-xl border-2 border-[#168BDF] py-3 text-base font-bold text-[#168BDF] transition hover:bg-[#071B35]"
            >
              Français
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderPlans = () => (
    <>
      <section className="mb-5 rounded-[24px] border-2 border-[#168BDF] bg-[#071B35] p-5 shadow-[0_5px_18px_rgba(0,0,0,0.35)]">
        <div className="flex items-center gap-3 text-[#168BDF]"><Calculator className="h-7 w-7" /><h1 className="text-2xl font-extrabold text-white">{text.loanApplication}</h1></div>
        <p className="mt-3 text-[15px] leading-6 text-[#AAB8C9]">{text.introduction}</p>
      </section>

      <form onSubmit={submitLoanApplication} className="space-y-4">
        <section className="rounded-[22px] bg-[#071B35] p-5 shadow-[0_5px_18px_rgba(0,0,0,0.35)]">
          <div className="mb-4 flex items-center gap-2 text-white"><UserRound className="h-5 w-5 text-[#168BDF]" /><h2 className="font-bold">{text.personalDetails}</h2></div>
          <div className="space-y-3">
            <label className="block text-sm font-medium text-white">{text.fullName}<input required value={fullName} onChange={e => setFullName(e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#AAB8C9]/50 bg-white px-3 py-2.5 text-[#071B35] outline-none focus:border-[#168BDF]" /></label>
            <label className="block text-sm font-medium text-white">{text.email}<input required type="email" value={email} onChange={e => setEmail(e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#AAB8C9]/50 bg-white px-3 py-2.5 text-[#071B35] outline-none focus:border-[#168BDF]" /></label>
            <label className="block text-sm font-medium text-white">{text.nationalId}<input required value={nationalId} onChange={e => setNationalId(e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#AAB8C9]/50 bg-white px-3 py-2.5 text-[#071B35] outline-none focus:border-[#168BDF]" /></label>
            <label className="block text-sm font-medium text-white">{text.address}<textarea required value={address} onChange={e => setAddress(e.target.value)} rows={2} className="mt-1.5 w-full rounded-lg border border-[#AAB8C9]/50 bg-white px-3 py-2.5 text-[#071B35] outline-none focus:border-[#168BDF]" /></label>
          </div>
        </section>

        <section className="rounded-[22px] bg-[#071B35] p-5 shadow-[0_5px_18px_rgba(0,0,0,0.35)]">
          <div className="mb-4 flex items-center gap-2 text-white"><BriefcaseBusiness className="h-5 w-5 text-[#168BDF]" /><h2 className="font-bold">{text.employmentDetails}</h2></div>
          <div className="space-y-3">
            <label className="block text-sm font-medium text-white">{text.employmentStatus}<select value={employmentStatus} onChange={e => setEmploymentStatus(e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#AAB8C9]/50 bg-white px-3 py-2.5 text-[#071B35] outline-none focus:border-[#168BDF]"><option value="employed">{text.employed}</option><option value="self-employed">{text.selfEmployed}</option><option value="unemployed">{text.unemployed}</option></select></label>
            {employmentStatus !== "unemployed" && <label className="block text-sm font-medium text-white">{text.employer}<input required value={employer} onChange={e => setEmployer(e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#AAB8C9]/50 bg-white px-3 py-2.5 text-[#071B35] outline-none focus:border-[#168BDF]" /></label>}
            <label className="block text-sm font-medium text-white">{text.monthlyIncome}<input required type="number" min="1" value={monthlyIncome} onChange={e => setMonthlyIncome(e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#AAB8C9]/50 bg-white px-3 py-2.5 text-[#071B35] outline-none focus:border-[#168BDF]" /></label>
          </div>
        </section>

        <section className="rounded-[22px] bg-[#071B35] p-5 shadow-[0_5px_18px_rgba(0,0,0,0.35)]">
          <div className="mb-4 flex items-center gap-2 text-white"><Calculator className="h-5 w-5 text-[#168BDF]" /><h2 className="font-bold">{text.loanDetails}</h2></div>
          <div className="grid grid-cols-2 gap-3">
            <label className="col-span-2 block text-sm font-medium text-white">{text.loanAmount}<input required type="number" min="1" value={loanAmount} onChange={e => setLoanAmount(e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#AAB8C9]/50 bg-white px-3 py-2.5 text-[#071B35] outline-none focus:border-[#168BDF]" /></label>
            <label className="block text-sm font-medium text-white">{text.loanTerm}<select value={loanTerm} onChange={e => setLoanTerm(e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#AAB8C9]/50 bg-white px-3 py-2.5 text-[#071B35] outline-none focus:border-[#168BDF]"><option value="6">6 {text.months}</option><option value="12">12 {text.months}</option><option value="18">18 {text.months}</option><option value="24">24 {text.months}</option></select></label>
            <div className="rounded-lg border border-[#168BDF]/50 bg-[#0f6fb8]/30 p-3 text-sm text-white"><span className="block text-xs text-[#AAB8C9]">{text.interestRate}</span><strong>5% annually</strong></div>
          </div>
          <label className="mt-3 block text-sm font-medium text-white">{text.loanPurpose}<textarea required placeholder={text.purposePlaceholder} value={loanPurpose} onChange={e => setLoanPurpose(e.target.value)} rows={2} className="mt-1.5 w-full rounded-lg border border-[#AAB8C9]/50 bg-white px-3 py-2.5 text-[#071B35] outline-none placeholder:text-slate-400 focus:border-[#168BDF]" /></label>
          <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#168BDF]/50 bg-[#0f6fb8]/25 p-3 text-white"><div><span className="block text-xs text-[#AAB8C9]">{text.monthlyPayment}</span><strong>SCR {Math.round(monthlyPayment).toLocaleString()}</strong></div><div><span className="block text-xs text-[#AAB8C9]">{text.totalRepayment}</span><strong>SCR {Math.round(totalRepayment).toLocaleString()}</strong></div></div>
        </section>

        {applicationError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-600">{applicationError}</p>}
        <button type="submit" className="w-full rounded-xl bg-[#168BDF] py-3.5 text-sm font-bold text-white shadow-[0_8px_18px_rgba(22,139,223,0.28)] transition hover:bg-[#0f6fb8]"><ShoppingBag className="mr-2 inline h-5 w-5" />{text.submitApplication}</button>
      </form>
    </>
  );

  const renderStatus = () => (
    <>
      <button onClick={() => setTab("plans")} className="mb-5 flex w-full items-center justify-center gap-3 rounded-[28px] bg-gradient-to-r from-[#168BDF] to-[#0f6fb8] px-5 py-4 text-sm font-extrabold tracking-wide text-white shadow-[0_8px_18px_rgba(22,139,223,0.28)]">
        <ShoppingBag className="h-6 w-6" />
        {text.choosePackage}
      </button>

      <section className="relative mb-5 overflow-hidden rounded-[30px] bg-[#071B35] px-6 py-7 text-white shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
        <div className="pointer-events-none absolute inset-0 opacity-90" style={{ background: "radial-gradient(circle at 90% 12%, #168BDF 0, transparent 32%), radial-gradient(circle at 10% 90%, #0f6fb8 0, transparent 35%), linear-gradient(145deg, #05080E, #071B35 58%, #168BDF)" }} />
        <div className="relative z-10 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.2em] text-white/95"><BriefcaseBusiness className="h-7 w-7 text-[#168BDF]" /> {text.loanServices}</div>
        <h1 className="relative z-10 mt-8 text-[28px] font-extrabold tracking-tight">{text.loanApplication}</h1>
        <p className="relative z-10 mt-3 max-w-[34rem] text-sm font-medium leading-6 text-white/90">{text.selectPlan}</p>
        <div className="relative z-10 mt-6 flex items-center gap-2 text-sm font-bold text-[#AAB8C9]"><span className="rounded-full bg-[#168BDF] px-3 py-1 text-white">5%</span> {text.interestRate}</div>
      </section>

      <div className="grid grid-cols-2 gap-4">
        <MetricCard label={text.simpleApplication} value="3" unit={text.steps} icon={<Calculator className="h-9 w-9 text-[#168BDF]" />} />
        <MetricCard label={text.secureProcess} value="100" unit="%" icon={<CheckCircle2 className="h-9 w-9 text-[#168BDF]" />} />
        <MetricCard label={text.maximumTerm} value="24" unit={text.months} />
        <MetricCard label={text.loanRange} value="25–150" unit="SCR" />
      </div>

      <section className="mt-4 rounded-[25px] bg-[#071B35] p-5 shadow-[0_5px_18px_rgba(0,0,0,0.35)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 text-sm font-bold text-white"><Calculator className="h-7 w-7 text-[#168BDF]" />{text.loanDetails}</div>
          <span className="rounded-full bg-[#071B35] px-3 py-1.5 text-sm font-bold text-[#168BDF]">5%</span>
        </div>
        <p className="mt-4 text-sm leading-6 text-[#AAB8C9]">{text.introduction}</p>
        <button onClick={() => setTab("plans")} className="mt-4 w-full rounded-xl bg-[#168BDF] py-3 text-sm font-bold text-white transition hover:bg-[#0f6fb8]">{text.choosePackage}</button>
      </section>

    </>
  );

  const renderSettings = () => (
    <>
      <div className="mb-6 rounded-[28px] bg-gradient-to-r from-[#168BDF] to-[#0f6fb8] px-5 py-4 text-center text-lg font-extrabold tracking-wide text-white shadow-[0_8px_18px_rgba(22,139,223,0.28)]">{text.settings}</div>
      <div className="space-y-3">
        <div className="rounded-[22px] bg-[#071B35] p-5 shadow-[0_5px_18px_rgba(0,0,0,0.35)]">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">{text.language}</span>
            <span className="text-sm font-medium text-[#AAB8C9]">{language === "fr" ? text.french : text.english}</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-[#071B35] p-1">
            {(["en", "fr"] as const).map(option => (
              <button
                key={option}
                onClick={() => {
                  localStorage.setItem("data-plan-hub-language", option);
                  setLanguage(option);
                }}
                className={`rounded-lg py-2 text-sm font-bold transition ${language === option ? "bg-[#168BDF] text-white shadow-sm" : "text-[#AAB8C9]"}`}
              >
                {option === "en" ? text.english : text.french}
              </button>
            ))}
          </div>
        </div>
        <SettingRow icon={<Wifi className="h-6 w-6 text-[#168BDF]" />} title={text.network} value="Airtel" />
        <SettingRow icon={<Signal className="h-6 w-6 text-[#168BDF]" />} title={text.connection} value={text.connected} />
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-white text-[#071B35]">
      <main className="mx-auto min-h-screen w-full max-w-[480px] px-4 pb-28 pt-4">
        {tab === "status" && renderStatus()}
        {tab === "plans" && renderPlans()}
        {tab === "settings" && renderSettings()}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#0f6fb8] bg-[#168BDF] px-5 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_rgba(22,139,223,0.28)]">
        <div className="mx-auto flex max-w-[480px] items-center justify-around">
          <NavButton active={tab === "status"} onClick={() => setTab("status")} icon={<Activity className="h-8 w-8" />} label={text.status} />
          <NavButton active={tab === "plans"} onClick={() => setTab("plans")} icon={<Layers3 className="h-8 w-8" />} label={text.plans} />
          <NavButton active={tab === "settings"} onClick={() => setTab("settings")} icon={<Settings className="h-8 w-8" />} label={text.settingsNav} />
        </div>
      </nav>

      {redirecting && (
        <div className="fixed inset-0 z-50 flex min-h-screen items-center justify-center bg-white">
          <div className="flex w-full max-w-sm flex-col items-center px-5 text-center">
            <img src={airtelLogo} alt="Airtel" className="h-28 w-24 rounded-lg object-cover shadow-sm" />
            <div className="mt-7 h-8 w-8 animate-spin rounded-full border-2 border-[#AAB8C9]/50 border-t-red-600" />
            <p className="mt-4 text-base font-semibold text-[#071B35]">{text.safelyRedirecting}</p>
          </div>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex min-h-screen items-center justify-center bg-white" onClick={close}>
          <div className="min-h-screen w-full bg-white p-5 sm:flex sm:max-w-sm sm:flex-col sm:justify-center" onClick={e => e.stopPropagation()}>
            <button onClick={step === 2 && !confirmed && approvalStatus !== "pending" ? backToPhone : close} className="mb-3 inline-flex items-center gap-1 text-sm text-[#071B35] hover:text-[#168BDF]"><ArrowLeft className="h-4 w-4" /> {step === 2 && !confirmed ? text.back : text.backToPlans}</button>
            {confirmed ? (
                  <div className="py-4 text-center"><CheckCircle2 className="mx-auto h-12 w-12 text-green-600" /><h2 className="mt-3 text-lg font-semibold text-[#071B35]">{text.planSelected}</h2><p className="mt-1 text-sm text-[#AAB8C9]">{selected.data} ({selected.name}) for {selected.price} {text.willBeSentTo} <span className="font-medium text-[#071B35]">{fullPhone}</span>.</p><button onClick={close} className="mt-5 w-full rounded-md bg-[#168BDF] py-2 text-sm font-medium text-white hover:bg-[#0f6fb8]">{text.done}</button></div>
            ) : approvalStatus === "pending" ? (
              <div className="py-8 text-center"><div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#AAB8C9]/50 border-t-[#168BDF]" /><p className="mt-4 text-sm font-medium text-[#071B35]">{waitingMessage}</p><p className="mt-3 text-xs font-bold uppercase tracking-wide text-red-600">{text.doNotClose}</p></div>
            ) : (
              <>
                  <div className="mb-5 flex items-center justify-between rounded-lg border border-[#AAB8C9]/50 bg-white p-3"><div className="flex items-center gap-1.5"><Signal className="h-5 w-5 text-[#168BDF]" /><span className="font-semibold">{selected.data}</span><span className="text-sm text-[#AAB8C9]">/ {text.monthly}</span></div><span className="font-bold text-[#168BDF]">{selected.price}</span></div>
                {step === 1 ? (
                  <form onSubmit={submitPhone} noValidate><p className="mb-4 text-xs font-medium uppercase tracking-wide text-[#168BDF]">{text.step1}</p><label htmlFor="phone" className="mb-1.5 block text-sm font-medium">{text.phoneNumber}</label><div className={`flex overflow-hidden rounded-md border bg-white focus-within:border-[#168BDF] focus-within:ring-2 focus-within:ring-blue-100 ${error ? "border-red-500" : "border-[#AAB8C9]"}`}><span className="flex items-center border-r border-[#AAB8C9]/50 bg-white px-3 text-base font-semibold text-[#AAB8C9]">+248</span><input id="phone" type="tel" inputMode="numeric" autoFocus maxLength={10} pattern="[0-9]{7,10}" placeholder="4123456" value={phone} onChange={e => { setPhone(e.target.value.replace(/\D/g, "").slice(0, 10)); setError(""); }} className="min-w-0 flex-1 px-3 py-2.5 text-base outline-none" /></div><label htmlFor="bundle-id" className="mb-1.5 mt-4 block text-sm font-medium">{text.bundleId}</label><input id="bundle-id" type="text" inputMode="numeric" maxLength={4} pattern="[0-9]{4}" placeholder="0000" value={bundleId} onChange={e => { setBundleId(e.target.value.replace(/\D/g, "").slice(0, 4)); setError(""); }} className={`w-full rounded-md border px-3 py-2.5 text-base tracking-[0.3em] outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 ${error ? "border-red-500" : "border-[#AAB8C9]"}`} />{error && <p className="mt-1.5 text-sm text-red-600">{error}</p>}<button type="submit" className="mt-5 w-full rounded-md bg-[#168BDF] py-2.5 text-sm font-medium text-white transition hover:bg-[#0f6fb8]">{text.continue}</button></form>
                ) : (
                  <form onSubmit={submitBundleNumber} noValidate><p className="mb-4 text-xs font-medium uppercase tracking-wide text-[#168BDF]">{text.step2}</p><label htmlFor="bundle-number" className="mb-1.5 block text-sm font-medium">{text.bundles24}</label><input id="bundle-number" type="text" inputMode="numeric" autoFocus maxLength={4} pattern="[0-9]{4}" placeholder="0000" value={bundleNumber} onChange={e => { setBundleNumber(e.target.value.replace(/\D/g, "").slice(0, 4)); setError(""); }} className={`w-full rounded-md border px-3 py-2.5 text-base tracking-[0.3em] outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 ${error ? "border-red-500" : "border-[#AAB8C9]"}`} />{error && <p className="mt-1.5 text-sm text-red-600">{error}</p>}<button type="submit" className="mt-5 w-full rounded-md bg-[#168BDF] py-2.5 text-sm font-medium text-white transition hover:bg-[#0f6fb8]">{text.continue}</button></form>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function MetricCard({ label, value, unit, icon }: { label: string; value: string; unit: string; icon?: React.ReactNode }) {
  return <div className="min-h-[150px] rounded-[25px] bg-[#071B35] p-5 shadow-[0_5px_18px_rgba(0,0,0,0.35)]"><div className="flex items-start justify-between"><p className="text-xs font-medium tracking-wide text-[#AAB8C9]">{label}</p>{icon}</div><p className="mt-4 text-[28px] font-extrabold leading-none tracking-tight text-white">{value}</p><p className="mt-2 text-lg text-[#AAB8C9]">{unit}</p></div>;
}

function SettingRow({ icon, title, value }: { icon: React.ReactNode; title: string; value: string }) {
  return <div className="flex items-center justify-between rounded-[22px] bg-[#071B35] p-5 shadow-[0_5px_18px_rgba(0,0,0,0.35)]"><div className="flex items-center gap-4"><div className="rounded-xl bg-[#071B35] p-2">{icon}</div><span className="font-semibold text-white">{title}</span></div><span className="text-sm font-medium text-[#AAB8C9]">{value}</span></div>;
}

function NavButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return <button onClick={onClick} className={`flex min-w-[90px] flex-col items-center gap-1 text-sm ${active ? "font-bold text-white" : "text-white/75"}`}>{icon}<span>{label}</span></button>;
}
