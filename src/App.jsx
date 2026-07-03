import { useState, useRef, useEffect } from "react";

const FLOWS = {
  child: ["signup", "fork", "verify", "consent", "activated"],
  teen: ["signup", "fork", "verify", "consent", "activated"],
  adult: ["signup", "fork", "assurance", "activated", "dashboard"],
};

// Wait/exception states borrow the step position of the screen they branch from.
const STEP_ALIAS = { pending: "verify", declined: "verify", turning18: "activated" };

// Short context shown next to the step counter; verify is resolved per path.
const STEP_CONTEXT = {
  assurance: "Age assurance",
  pending: "Awaiting parent",
  declined: "Consent not granted",
  consent: "Consent choices",
  turning18: "Turning 18",
  dashboard: "Privacy hub",
};

const PURPOSE_DEFS = [
  { key: "core", required: true },
  { key: "recs", required: false },
  { key: "ads", required: false },
];

const CONSENT_COPY = {
  en: {
    titleChild: "Consent summary",
    titleTeen: "Your data, explained",
    subChild: "Reviewed and approved by parent. Choose which purposes this account's data may be used for. Consent is asked per purpose, never bundled.",
    subTeen: "The DPDP Act requires consent to be specific to each purpose, never bundled. Your parent sees a summary, not every detail.",
    required: "Required",
    neverTitle: "What we never collect",
    never: ["Behavioural profiles or tracking", "Targeted-advertising identifiers", "Precise location"],
    note: "This notice is available in English and Hindi — switch with the EN / हिं toggle above. Production systems must offer it in English and all 22 languages of the Eighth Schedule.",
    agreeChild: "Approve and Activate",
    agreeTeen: "Agree and Continue",
    purposes: {
      core: "Account creation and core service functioning",
      recs: "Personalised recommendations",
      ads: "Contextual (non-targeted) advertising",
    },
  },
  hi: {
    titleChild: "सहमति सारांश",
    titleTeen: "आपका डेटा, समझाया गया",
    subChild: "माता-पिता द्वारा समीक्षित और स्वीकृत। चुनें कि इस खाते का डेटा किन उद्देश्यों के लिए उपयोग हो सकता है। सहमति हर उद्देश्य के लिए अलग से ली जाती है।",
    subTeen: "DPDP अधिनियम के अनुसार सहमति हर उद्देश्य के लिए अलग से ली जाती है, कभी एक साथ नहीं। आपके माता-पिता को केवल सारांश दिखता है।",
    required: "अनिवार्य",
    neverTitle: "जो हम कभी एकत्र नहीं करते",
    never: ["व्यवहार प्रोफ़ाइल या ट्रैकिंग", "लक्षित विज्ञापन पहचानकर्ता", "सटीक लोकेशन"],
    note: "यह सूचना ऊपर दिए EN / हिं टॉगल से अंग्रेज़ी और हिन्दी में उपलब्ध है। वास्तविक प्रणालियों में इसे अंग्रेज़ी और आठवीं अनुसूची की सभी 22 भाषाओं में उपलब्ध कराना होगा।",
    agreeChild: "स्वीकृत करें और सक्रिय करें",
    agreeTeen: "सहमत हों और जारी रखें",
    purposes: {
      core: "खाता निर्माण और मुख्य सेवा संचालन",
      recs: "व्यक्तिगत अनुशंसाएँ",
      ads: "प्रासंगिक (गैर-लक्षित) विज्ञापन",
    },
  },
};

const RATIONALE = {
  signup: {
    clause: "DPDP Act, Sections 5 and 6 · Notice before consent",
    text: "Age is collected first because it decides which consent regime applies. No other personal data is processed until the correct path is known.",
  },
  fork: {
    clause: "DPDP Act, Section 9 · Children's data",
    text: "The Act treats everyone under 18 as a child, but risk isn't uniform. Splitting under-13 from 13–17 matches verification friction to actual risk instead of applying maximum friction to every minor.",
  },
  assurance: {
    clause: "DPDP Act, Section 9(1) · Verifiable consent",
    text: "Self-declared age fails audit. An existing trust signal — payment method, ID token — verifies adulthood without a document upload: assurance at minimal added friction.",
  },
  verify_child: {
    clause: "DPDP Act, Section 9(1) · Verifiable parental consent",
    text: "Under-13 accounts are highest-risk, so parent identity is verified through DigiLocker, a government-backed rail. We verify without storing documents — data minimisation by design.",
  },
  verify_teen: {
    clause: "DPDP Act, Section 9(1) · Proportionate verification",
    text: "Teens get a lighter parent-OTP confirmation: consent stays verifiable while cutting drop-off versus full identity verification. A deliberate, risk-based trade-off.",
  },
  pending: {
    clause: "DPDP Act, Section 9(1) · No processing before consent",
    text: "Until the parent acts, the account stays dormant and holds no personal data. The request expires after 7 days because consent can never be presumed from silence.",
  },
  declined: {
    clause: "DPDP Act, Section 6 · Refusal is a valid outcome",
    text: "Declining leaves the user no worse off: nothing is retained, and they're not penalised beyond not receiving the service that needed the data.",
  },
  consent: {
    clause: "DPDP Act, Sections 6 and 9(3) · Specific, unbundled consent",
    text: "Each purpose is a separate, revocable choice — bundled 'agree to all' consent is invalid. Tracking and targeted ads are prohibited for children outright, so they're never even offered.",
  },
  activated: {
    clause: "DPDP Act, Section 5 · Transparency",
    text: "The confirmation states exactly which consent regime the account operates under, so the user — and an auditor — can trace it later.",
  },
  turning18: {
    clause: "DPDP Act, Section 9 · Consent doesn't outlive its basis",
    text: "Parental consent lapses when the child becomes an adult. The new adult reconfirms each purpose personally; silence pauses processing rather than silently extending it.",
  },
  dashboard: {
    clause: "DPDP Act, Sections 11 to 14 · Data principal rights",
    text: "Access, correction, erasure, withdrawal and grievance live in one place. Withdrawal is one tap because the Act requires it to be as easy as giving consent.",
  },
};

function ThemeToggle({ theme, onToggle }) {
  const dark = theme === "dark";
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={onToggle}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
    >
      {dark ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      )}
    </button>
  );
}

function Button({ children, onClick, variant = "primary", disabled }) {
  return (
    <button type="button" className={`btn btn-${variant}`} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}

function TextLink({ children, onClick, muted, className, ...rest }) {
  const classes = ["textlink", muted && "textlink-muted", className].filter(Boolean).join(" ");
  return (
    <button type="button" className={classes} onClick={onClick} {...rest}>
      {children}
    </button>
  );
}

function Title({ children }) {
  return <h1 className="title">{children}</h1>;
}

function Sub({ children }) {
  return <p className="sub">{children}</p>;
}

function FieldError({ id, children }) {
  return (
    <p className="field-error" id={id} aria-live="polite">
      {children || ""}
    </p>
  );
}

function Spinner() {
  return (
    <div className="spinner-wrap" role="status">
      <div className="spinner" aria-hidden="true" />
      <div className="spinner-text">Verifying…</div>
    </div>
  );
}

function Switch({ on, onClick, labelledBy }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-labelledby={labelledBy} className="switch" onClick={onClick}>
      <span className="knob" aria-hidden="true" />
    </button>
  );
}

function LangSwitch({ lang, setLang }) {
  return (
    <div className="seg" role="group" aria-label="Notice language">
      <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>
        EN
      </button>
      <button type="button" lang="hi" aria-pressed={lang === "hi"} onClick={() => setLang("hi")}>
        हिं
      </button>
    </div>
  );
}

function PurposeList({ purposes, setPurposes, t, lang, idPrefix }) {
  return (
    <div className="purpose-list" lang={lang === "hi" ? "hi" : undefined}>
      {PURPOSE_DEFS.map((p) => (
        <label key={p.key} className="purpose-row" htmlFor={`${idPrefix}-${p.key}`}>
          <input
            id={`${idPrefix}-${p.key}`}
            type="checkbox"
            className="checkbox"
            checked={purposes[p.key]}
            disabled={p.required}
            onChange={() => setPurposes({ ...purposes, [p.key]: !purposes[p.key] })}
          />
          <span className="purpose-name">{t.purposes[p.key]}</span>
          {p.required && <span className="badge">{t.required}</span>}
        </label>
      ))}
    </div>
  );
}

function Notice({ tone = "warn", icon, children }) {
  return (
    <div className={`notice notice-${tone}`}>
      {icon && (
        <span className="notice-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <div>{children}</div>
    </div>
  );
}

function WhyThis({ info, open, onToggle }) {
  if (!info) return null;
  return (
    <div className="why">
      <TextLink onClick={onToggle} aria-expanded={open} aria-controls="why-panel">
        {open ? "Hide rationale" : "Why this screen?"}
      </TextLink>
      {open && (
        <div className="why-panel" id="why-panel">
          <div className="why-clause">{info.clause}</div>
          <p className="why-text">{info.text}</p>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [screen, setScreen] = useState("signup");
  const [path, setPath] = useState(null);
  const [age, setAge] = useState("");
  const [ageError, setAgeError] = useState("");
  const [code, setCode] = useState("");
  const [input, setInput] = useState("");
  const [error, setError] = useState(false);
  const [otp, setOtp] = useState(["", "", "", ""]);
  const [otpError, setOtpError] = useState(false);
  const [resent, setResent] = useState(false);
  const [parentPhone, setParentPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [consentActive, setConsentActive] = useState(true);
  const [purposes, setPurposes] = useState({ core: true, recs: false, ads: false });
  const [lang, setLang] = useState("en");
  const [showWhy, setShowWhy] = useState(false);
  // The pre-paint script in index.html has already stamped data-theme.
  const [theme, setTheme] = useState(() => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"));
  const history = useRef([]);
  const otpRefs = useRef([]);
  const cardRef = useRef(null);
  const mounted = useRef(false);

  // Move focus to the card whenever the step changes, so keyboard and
  // screen-reader users land on the new content instead of a stale position.
  useEffect(() => {
    if (mounted.current) cardRef.current?.focus();
    else mounted.current = true;
  }, [screen, busy]);

  // Every flow is 5 screens long; pre-fork screens are shared, so any flow works before a path is chosen.
  const flow = FLOWS[path] || FLOWS.adult;
  const totalSteps = flow.length;
  const stepNum = Math.max(1, flow.indexOf(STEP_ALIAS[screen] || screen) + 1);

  const goto = (next) => {
    history.current.push(screen);
    setShowWhy(false);
    setScreen(next);
  };

  const goBack = () => {
    const prev = history.current.pop();
    if (prev) {
      setShowWhy(false);
      setScreen(prev);
    }
  };

  const advance = (next, delay = 700) => {
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      goto(next);
    }, delay);
  };

  const reset = () => {
    setScreen("signup");
    setPath(null);
    setAge("");
    setAgeError("");
    setCode("");
    setInput("");
    setError(false);
    setOtp(["", "", "", ""]);
    setOtpError(false);
    setResent(false);
    setParentPhone("");
    setConsentActive(true);
    setPurposes({ core: true, recs: false, ads: false });
    setLang("en");
    setShowWhy(false);
    history.current = [];
  };

  const submitAge = () => {
    const n = Number(age);
    if (!Number.isInteger(n) || n < 5 || n > 100) {
      setAgeError("Please enter a valid age between 5 and 100.");
      return;
    }
    goto("fork");
  };

  const goVerifyFromFork = (p) => {
    setPath(p);
    if (p === "adult") {
      setCode(String(Math.floor(1000 + Math.random() * 9000)));
      setInput("");
      setError(false);
      goto("assurance");
    } else {
      goto("verify");
    }
  };

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // Storage unavailable (private mode, blocked): the choice still applies for this session.
    }
  };

  const resendOtp = () => {
    setOtp(["", "", "", ""]);
    setOtpError(false);
    setResent(true);
    otpRefs.current[0]?.focus();
  };

  const canBack = history.current.length > 0 && !["signup", "activated", "dashboard"].includes(screen);
  const t = CONSENT_COPY[lang];
  const rationaleKey = screen === "verify" ? `verify_${path}` : screen;
  const contextLabel =
    screen === "verify" ? (path === "child" ? "Parent verification" : "Parent confirmation") : STEP_CONTEXT[screen];

  return (
    <main>
      <div className="top-bar">
        <ThemeToggle theme={theme} onToggle={toggleTheme} />
      </div>
      <div className="progress-area">
        <p className="step-label" id="step-label">
          Step {stepNum} of {totalSteps}
          {contextLabel ? ` · ${contextLabel}` : ""}
        </p>
        <div
          className="progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={totalSteps}
          aria-valuenow={stepNum}
          aria-labelledby="step-label"
        >
          <div className="progress-fill" style={{ transform: `scaleX(${stepNum / totalSteps})` }} />
        </div>
      </div>

      <div className="card screen" key={busy ? "busy" : screen} ref={cardRef} tabIndex={-1}>
        {!busy && canBack && (
          <TextLink className="back" onClick={goBack}>
            ← Back
          </TextLink>
        )}

        {busy && <Spinner />}

        {!busy && screen === "signup" && (
          <div>
            <Title>Create your account</Title>
            <Sub>Enter your age. This decides which consent path applies under India's DPDP Act.</Sub>
            <label className="field-label" htmlFor="age-input">
              Age
            </label>
            <input
              id="age-input"
              className="input"
              type="number"
              inputMode="numeric"
              placeholder="e.g. 15"
              value={age}
              min={5}
              max={100}
              step={1}
              aria-invalid={ageError ? true : undefined}
              aria-describedby="age-error"
              onChange={(e) => {
                setAge(e.target.value);
                setAgeError("");
              }}
              onKeyDown={(e) => e.key === "Enter" && age && submitAge()}
            />
            <FieldError id="age-error">{ageError}</FieldError>
            <Button disabled={!age} onClick={submitAge}>
              Continue
            </Button>
          </div>
        )}

        {!busy && screen === "fork" && (() => {
          const n = parseInt(age, 10);
          const bracket = n < 13 ? "child" : n < 18 ? "teen" : "adult";
          const copy = {
            child: "Accounts for users under 13 require full parental verification before activation.",
            teen: "DPDP treats all under-18 users as children, so consent is mandatory. This path uses a lighter, parent-confirmed flow.",
            adult: "No parental consent is required, but age still needs to be assured, not just typed.",
          };
          const label = { child: "Start Parent Verification", teen: "Start Consent Confirmation", adult: "Continue" };
          return (
            <div>
              <Title>Age declared: {age}</Title>
              <Sub>{copy[bracket]}</Sub>
              <Button onClick={() => goVerifyFromFork(bracket)}>{label[bracket]}</Button>
            </div>
          );
        })()}

        {!busy && screen === "assurance" && (
          <div>
            <Title>Confirm you are 18 or older</Title>
            <Sub>
              Self-declared age alone isn't accepted. Type the code below. Production systems would use a real signal,
              such as a linked payment method or ID token, instead of a typed number.
            </Sub>
            <div className="code-display">{code}</div>
            <label className="field-label" htmlFor="assurance-input">
              Verification code
            </label>
            <input
              id="assurance-input"
              className="input"
              type="text"
              inputMode="numeric"
              placeholder="Type the code shown above"
              value={input}
              aria-invalid={error ? true : undefined}
              aria-describedby="assurance-error"
              onChange={(e) => {
                setInput(e.target.value);
                setError(false);
              }}
            />
            <FieldError id="assurance-error">{error ? "Code doesn't match. Try again." : ""}</FieldError>
            <Button onClick={() => (input === code ? advance("activated") : setError(true))}>Confirm</Button>
          </div>
        )}

        {!busy && screen === "verify" && path === "child" && (
          <div>
            <Title>Verify with DigiLocker</Title>
            <Sub>
              Your parent confirms identity through DigiLocker, India's government-backed verification service. No
              documents are stored by YouTube.
            </Sub>
            <label className="field-label" htmlFor="phone-input">
              Parent mobile number
            </label>
            <div className="phone-row">
              <span className="phone-prefix">+91</span>
              <input
                id="phone-input"
                className="input"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                placeholder="10-digit mobile number"
                value={parentPhone}
                onChange={(e) => setParentPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
              />
            </div>
            <Button disabled={parentPhone.length !== 10} onClick={() => advance("pending")}>
              Send Verification Request
            </Button>
          </div>
        )}

        {!busy && screen === "verify" && path === "teen" && (
          <div>
            <Title>Confirm with your parent</Title>
            <Sub>A one-time code was sent to your parent's phone. This confirms consent without full identity verification.</Sub>
            <div className="otp-row" role="group" aria-label="One-time code, 4 digits">
              {otp.map((val, i) => (
                <input
                  key={i}
                  ref={(el) => (otpRefs.current[i] = el)}
                  className="otp-input"
                  value={val}
                  maxLength={1}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  aria-label={`OTP digit ${i + 1}`}
                  aria-invalid={otpError ? true : undefined}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "").slice(-1);
                    const next = [...otp];
                    next[i] = v;
                    setOtp(next);
                    setOtpError(false);
                    if (v && i < otp.length - 1) otpRefs.current[i + 1]?.focus();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Backspace" && !otp[i] && i > 0) otpRefs.current[i - 1]?.focus();
                  }}
                  onPaste={(e) => {
                    e.preventDefault();
                    const digits = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, otp.length).split("");
                    if (!digits.length) return;
                    const next = otp.map((_, j) => digits[j] || "");
                    setOtp(next);
                    setOtpError(false);
                    otpRefs.current[Math.min(digits.length, otp.length - 1)]?.focus();
                  }}
                />
              ))}
            </div>
            <FieldError id="otp-error">{otpError ? "Enter all 4 digits." : ""}</FieldError>
            <div className="otp-meta">
              <TextLink onClick={resendOtp}>Resend code</TextLink>
              <span className="sent" aria-live="polite">
                {resent ? "New code sent ✓" : ""}
              </span>
            </div>
            <Button onClick={() => (otp.every((d) => d !== "") ? advance("consent") : setOtpError(true))}>Confirm OTP</Button>
            <div className="center-link">
              <TextLink muted onClick={() => goto("declined")}>
                What if my parent declines?
              </TextLink>
            </div>
          </div>
        )}

        {!busy && screen === "pending" && (
          <div>
            <Title>Waiting for your parent</Title>
            <Sub>
              A consent request was sent to +91 {parentPhone || "XXXXXXXXXX"}. The account stays dormant — no personal
              data is collected — until they respond.
            </Sub>
            <Notice tone="warn" icon="⏳">
              Request expires in <strong>7 days</strong> — consent is never presumed from silence.
            </Notice>
            <Button onClick={() => advance("consent")}>Simulate: Parent Approves</Button>
            <Button variant="outline" onClick={() => goto("declined")}>
              Simulate: Parent Declines
            </Button>
          </div>
        )}

        {!busy && screen === "declined" && (
          <div>
            <Title>Your parent declined</Title>
            <Sub>
              The account was not activated, and everything entered during signup has been deleted. Declining has no
              other consequence — you can try again anytime with your parent's agreement.
            </Sub>
            <Notice tone="danger" icon="🗑">
              Signup data erased. Nothing is retained from this attempt.
            </Notice>
            <Button onClick={() => goto("verify")}>Send a New Request</Button>
            <Button variant="outline" onClick={reset}>
              Restart Demo
            </Button>
          </div>
        )}

        {!busy && screen === "consent" && (
          <div>
            <div className="card-head">
              <LangSwitch lang={lang} setLang={setLang} />
            </div>
            <div lang={lang === "hi" ? "hi" : undefined}>
              <Title>{path === "child" ? t.titleChild : t.titleTeen}</Title>
              <Sub>{path === "child" ? t.subChild : t.subTeen}</Sub>
              <PurposeList purposes={purposes} setPurposes={setPurposes} t={t} lang={lang} idPrefix="consent" />
              <section className="never">
                <h2 className="never-title">{t.neverTitle}</h2>
                {t.never.map((item) => (
                  <div className="never-row" key={item}>
                    <span className="never-x" aria-hidden="true">
                      ✕
                    </span>
                    {item}
                  </div>
                ))}
              </section>
              <p className="note">{t.note}</p>
              <Button onClick={() => advance("activated")}>{path === "child" ? t.agreeChild : t.agreeTeen}</Button>
            </div>
          </div>
        )}

        {!busy && screen === "activated" && (
          <div className="text-center">
            <div className="success-mark" aria-hidden="true">
              ✓
            </div>
            <Title>Account activated</Title>
            <Sub>
              {path === "child" && "Your child's account is live under verified parental consent."}
              {path === "teen" && "Your account is live with parent-confirmed consent."}
              {path === "adult" && "Your account is live. No parental consent applies to adult accounts."}
            </Sub>
            {path === "adult" ? (
              <Button onClick={() => goto("dashboard")}>Go to Privacy Hub</Button>
            ) : (
              <>
                <Button onClick={() => goto("turning18")}>Preview: What Changes at 18?</Button>
                <Button variant="outline" onClick={reset}>
                  Restart Demo
                </Button>
              </>
            )}
          </div>
        )}

        {!busy && screen === "turning18" && (
          <div>
            <Title>Turning 18? Reconfirm your consent</Title>
            <Sub>
              Consent given by your parent lapses when you become an adult. On your 18th birthday we ask you to confirm
              each purpose yourself. No response within 30 days pauses processing — it is never silently extended.
            </Sub>
            <PurposeList purposes={purposes} setPurposes={setPurposes} t={t} lang={lang} idPrefix="t18" />
            <Button
              onClick={() => {
                setPath("adult");
                advance("dashboard");
              }}
            >
              Reconfirm and Continue
            </Button>
          </div>
        )}

        {!busy && screen === "dashboard" && (
          <div>
            <Title>Privacy Hub</Title>
            <Sub>View, correct, erase, or withdraw consent anytime.</Sub>
            {!consentActive && (
              <Notice tone="danger">
                <strong>Consent withdrawn.</strong> Processing of your personal data has stopped. Optional features are
                paused, and collected data is scheduled for erasure in 30 days unless consent is granted again. Basic
                account access remains until then.
              </Notice>
            )}
            <div className="panel">
              <ul className="rights-list">
                {["View collected data", "Request correction", "Request erasure", "Consent history"].map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <div className="panel-row">
                <div>
                  <div className="panel-row-title" id="consent-switch-label">
                    Data processing consent
                  </div>
                  <div className="panel-row-sub" aria-live="polite">
                    {consentActive ? "Active" : "Withdrawn"}
                  </div>
                </div>
                <Switch on={consentActive} onClick={() => setConsentActive(!consentActive)} labelledBy="consent-switch-label" />
              </div>
            </div>
            <p className="caption">Rights entries above are illustrative in this prototype; in production each opens its own flow.</p>
            <div className="panel grievance">
              <h2 className="panel-title">Grievance & contact</h2>
              <div className="panel-strong">Data Protection Officer · dpo@example.in</div>
              <p className="panel-text">
                Grievances are resolved by the Data Fiduciary first. If unresolved, you may escalate to the Data
                Protection Board of India.
              </p>
            </div>
            <Button variant="outline" onClick={reset}>
              Restart Demo
            </Button>
          </div>
        )}

        {!busy && <WhyThis info={RATIONALE[rationaleKey]} open={showWhy} onToggle={() => setShowWhy(!showWhy)} />}
      </div>
    </main>
  );
}
