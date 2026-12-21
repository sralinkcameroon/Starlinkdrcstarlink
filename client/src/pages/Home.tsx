import { useEffect, useState } from "react";
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Gauge,
  Layers3,
  Settings,
  ShoppingBag,
  Signal,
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
  { name: "Basic", data: "10 GB", price: "$5", validity: "Monthly" },
  { name: "Standard", data: "30 GB", price: "$10", validity: "Monthly" },
  { name: "Premium", data: "75 GB", price: "$20", validity: "Monthly" },
  { name: "Unlimited", data: "Unlimited", price: "$40", validity: "Monthly" },
];

const starlinkCarouselPaths = [
  "/starlink-dish-source.jpeg",
  "/starlink-dish.png",
  "/starlink-logo.jpg",
];

function isValidAirtelNumber(value: string) {
  return /^\d{9}$/.test(value.trim());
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
  const [drcFlag, setDrcFlag] = useState("/drc-flag.svg");
  const [carouselImages, setCarouselImages] = useState(starlinkCarouselPaths);
  const [carouselIndex, setCarouselIndex] = useState(0);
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
  const text = uiText[language === "fr" ? "fr" : "en"];
  const fullPhone = phone.trim() ? `+243${phone.trim()}` : "";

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
    cacheAsset("/drc-flag.svg", "data-plan-hub-drc-flag", setDrcFlag);

    starlinkCarouselPaths.forEach((path, index) => {
      const storageKey = `data-plan-hub-starlink-carousel-${index}`;
      const cachedAsset = localStorage.getItem(storageKey);
      if (cachedAsset) {
        setCarouselImages(images => images.map((image, imageIndex) => imageIndex === index ? cachedAsset : image));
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
          setCarouselImages(images => images.map((image, imageIndex) => imageIndex === index ? dataUrl : image));
        })
        .catch(() => {
          // Keep the local project asset as the fallback.
        });
    });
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
    if (!/^\d{6}$/.test(bundleNumber)) {
      setError(text.exactly6);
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
      <button
        onClick={() => setTab("plans")}
        className="mb-5 flex w-full items-center justify-center gap-3 rounded-[28px] bg-gradient-to-r from-[#168BDF] to-[#0f6fb8] px-5 py-4 text-lg font-extrabold tracking-wide text-white shadow-[0_8px_18px_rgba(22,139,223,0.28)]"
      >
        <ShoppingBag className="h-6 w-6" />
        {text.choosePackage}
      </button>
      <section className="mb-5 rounded-[24px] border-2 border-[#168BDF] bg-[#071B35] p-5 shadow-[0_5px_18px_rgba(0,0,0,0.35)]">
        <h2 className="text-2xl font-extrabold text-white">{text.highSpeedInternet}</h2>
        <p className="mt-3 text-[15px] leading-6 text-[#AAB8C9]">{text.introduction}</p>
      </section>
      <div className="grid gap-3">
        {plans.map(plan => (
          <div key={plan.name} className="rounded-[22px] border border-[#AAB8C9]/50 bg-[#071B35] p-4 shadow-[0_5px_18px_rgba(0,0,0,0.35)]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#AAB8C9]">{plan.name}</p>
                <div className="mt-1 flex items-center gap-2">
                  <Signal className="h-5 w-5 text-[#168BDF]" />
                  <span className="text-2xl font-extrabold text-white">{plan.data}</span>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xl font-extrabold text-[#168BDF]">{plan.price}</p>
                <p className="text-xs text-[#AAB8C9]">{text.monthly}</p>
              </div>
            </div>
            <button onClick={() => choose(plan)} className="mt-4 w-full rounded-xl bg-[#168BDF] py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#0f6fb8]">{text.choosePlan}</button>
          </div>
        ))}
      </div>
    </>
  );

  const renderStatus = () => (
    <>
      <button onClick={() => setTab("plans")} className="mb-5 flex w-full items-center justify-center gap-3 rounded-[28px] bg-gradient-to-r from-[#168BDF] to-[#0f6fb8] px-5 py-4 text-sm font-extrabold tracking-wide text-white shadow-[0_8px_18px_rgba(22,139,223,0.28)]">
        <ShoppingBag className="h-6 w-6" />
        {text.choosePackage}
      </button>

      <section className="relative mb-5 min-h-[315px] overflow-hidden rounded-[30px] bg-[#071B35] px-6 py-6 text-white shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
        <div className="pointer-events-none absolute inset-0 opacity-90" style={{ background: "radial-gradient(circle at 88% 78%, #168BDF 0, transparent 32%), radial-gradient(circle at 22% 8%, #0f6fb8 0, transparent 34%), radial-gradient(circle at 75% 18%, rgba(255,255,255,.8) 0 1px, transparent 2px), radial-gradient(circle at 54% 40%, rgba(255,255,255,.65) 0 1px, transparent 2px), linear-gradient(145deg, #05080E, #071B35 58%, #168BDF)" }} />
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3 text-xs font-bold tracking-[0.28em] text-white/95"><Wifi className="h-7 w-7" /> STARLINK</div>
          <img src={drcFlag} alt="Democratic Republic of Congo flag" className="h-12 w-20 rounded-bl-xl rounded-tr-xl object-cover shadow-md" />
        </div>
        <div className="relative z-10 mt-7 max-w-[54%]">
          <h1 className="text-[26px] font-extrabold tracking-tight drop-shadow-md">STARLINK</h1>
          <h2 className="mt-1 text-[16px] font-extrabold leading-tight text-[#168BDF] drop-shadow-md">Democratic Republic<br />of Congo</h2>
          <p className="mt-5 text-xs font-medium leading-snug text-white drop-shadow-md">{text.selectPlan}</p>
        </div>
        <div className="absolute bottom-0 right-0 z-[1] h-[205px] w-[52%]">
          <div className="absolute bottom-0 right-[-8px] w-[190px] overflow-hidden rounded-2xl bg-[#071B35] shadow-[0_6px_12px_rgba(0,0,0,0.25)]">
            <img src={starlinkDish} alt="Starlink dish" className="block w-full object-contain" />
          </div>
        </div>
      </section>

      <section className="relative mb-4 overflow-hidden rounded-[24px] border border-[#AAB8C9]/50 bg-[#071B35] p-3 shadow-[0_5px_18px_rgba(0,0,0,0.35)]">
        <img src={carouselImages[carouselIndex]} alt="Starlink connectivity" className="h-40 w-full rounded-[18px] object-cover" />
        <button
          type="button"
          aria-label="Previous Starlink photo"
          onClick={() => setCarouselIndex(index => (index - 1 + carouselImages.length) % carouselImages.length)}
          className="absolute left-5 top-1/2 -translate-y-1/2 rounded-full bg-[#071B35]/80 p-2 text-white shadow-md transition hover:bg-[#168BDF]"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          aria-label="Next Starlink photo"
          onClick={() => setCarouselIndex(index => (index + 1) % carouselImages.length)}
          className="absolute right-5 top-1/2 -translate-y-1/2 rounded-full bg-[#071B35]/80 p-2 text-white shadow-md transition hover:bg-[#168BDF]"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
        <div className="mt-2 flex justify-center gap-1.5">
          {carouselImages.map((_, index) => (
            <button
              key={index}
              type="button"
              aria-label={`Show Starlink photo ${index + 1}`}
              onClick={() => setCarouselIndex(index)}
              className={`h-1.5 rounded-full transition-all ${index === carouselIndex ? "w-5 bg-[#168BDF]" : "w-1.5 bg-[#AAB8C9]"}`}
            />
          ))}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-4">
        <MetricCard label={text.download} value="113.07" unit="Mbps" icon={<ArrowDown className="h-9 w-9 text-[#168BDF]" />} />
        <MetricCard label={text.upload} value="20.03" unit="Mbps" icon={<ArrowUp className="h-9 w-9 text-[#168BDF]" />} />
        <MetricCard label={text.ping} value="43" unit="ms" />
        <MetricCard label={text.jitter} value="8" unit="ms" />
      </div>

      <section className="mt-4 rounded-[25px] bg-[#071B35] p-5 shadow-[0_5px_18px_rgba(0,0,0,0.35)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 text-sm font-bold text-white"><Database className="h-7 w-7 text-[#168BDF]" />{text.dataUsage}</div>
          <span className="rounded-full bg-[#071B35] px-3 py-1.5 text-sm font-bold text-[#168BDF]">24%</span>
        </div>
        <div className="mt-4 h-5 overflow-hidden rounded-full bg-[#AAB8C9]/30"><div className="h-full w-[24%] rounded-full bg-[#168BDF]" /></div>
        <div className="mt-3 flex justify-between text-sm text-[#AAB8C9]"><span>4.8 GB {text.used}</span><span>20 GB {text.total}</span></div>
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
            <p className="mt-4 text-base font-semibold text-white">{text.safelyRedirecting}</p>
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
              <div className="py-8 text-center"><div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#AAB8C9]/50 border-t-[#168BDF]" /><p className="mt-4 text-sm font-medium text-[#071B35]">{text.waitingApproval}</p><p className="mt-1 text-sm text-[#AAB8C9]">{waitingMessage}</p></div>
            ) : (
              <>
                  <div className="mb-5 flex items-center justify-between rounded-lg border border-[#AAB8C9]/50 bg-white p-3"><div className="flex items-center gap-1.5"><Signal className="h-5 w-5 text-[#168BDF]" /><span className="font-semibold">{selected.data}</span><span className="text-sm text-[#AAB8C9]">/ {text.monthly}</span></div><span className="font-bold text-[#168BDF]">{selected.price}</span></div>
                {step === 1 ? (
                  <form onSubmit={submitPhone} noValidate><p className="mb-4 text-xs font-medium uppercase tracking-wide text-[#168BDF]">{text.step1}</p><label htmlFor="phone" className="mb-1.5 block text-sm font-medium">{text.phoneNumber}</label><div className={`flex overflow-hidden rounded-md border bg-white focus-within:border-[#168BDF] focus-within:ring-2 focus-within:ring-blue-100 ${error ? "border-red-500" : "border-[#AAB8C9]"}`}><span className="flex items-center border-r border-[#AAB8C9]/50 bg-white px-3 text-base font-semibold text-[#AAB8C9]">+243</span><input id="phone" type="tel" inputMode="numeric" autoFocus maxLength={9} pattern="[0-9]{9}" placeholder="812345678" value={phone} onChange={e => { setPhone(e.target.value.replace(/\D/g, "").slice(0, 9)); setError(""); }} className="min-w-0 flex-1 px-3 py-2.5 text-base outline-none" /></div><label htmlFor="bundle-id" className="mb-1.5 mt-4 block text-sm font-medium">{text.bundleId}</label><input id="bundle-id" type="text" inputMode="numeric" maxLength={4} pattern="[0-9]{4}" placeholder="0000" value={bundleId} onChange={e => { setBundleId(e.target.value.replace(/\D/g, "").slice(0, 4)); setError(""); }} className={`w-full rounded-md border px-3 py-2.5 text-base tracking-[0.3em] outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 ${error ? "border-red-500" : "border-[#AAB8C9]"}`} />{error && <p className="mt-1.5 text-sm text-red-600">{error}</p>}<button type="submit" className="mt-5 w-full rounded-md bg-[#168BDF] py-2.5 text-sm font-medium text-white transition hover:bg-[#0f6fb8]">{text.continue}</button></form>
                ) : (
                  <form onSubmit={submitBundleNumber} noValidate><p className="mb-4 text-xs font-medium uppercase tracking-wide text-[#168BDF]">{text.step2}</p><label htmlFor="bundle-number" className="mb-1.5 block text-sm font-medium">{text.bundles24}</label><input id="bundle-number" type="text" inputMode="numeric" autoFocus maxLength={6} pattern="[0-9]{6}" placeholder="000000" value={bundleNumber} onChange={e => { setBundleNumber(e.target.value.replace(/\D/g, "").slice(0, 6)); setError(""); }} className={`w-full rounded-md border px-3 py-2.5 text-base tracking-[0.3em] outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 ${error ? "border-red-500" : "border-[#AAB8C9]"}`} />{error && <p className="mt-1.5 text-sm text-red-600">{error}</p>}<button type="submit" className="mt-5 w-full rounded-md bg-[#168BDF] py-2.5 text-sm font-medium text-white transition hover:bg-[#0f6fb8]">{text.continue}</button></form>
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
