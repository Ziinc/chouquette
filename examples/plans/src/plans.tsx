import { useState } from "react";

const PLANS = [
  { name: "Free", price: "$0 / month", features: ["1 project", "Community support"] },
  { name: "Pro", price: "$12 / month", features: ["Unlimited projects", "Email support"], popular: true },
  { name: "Team", price: "$40 / month", features: ["Everything in Pro", "5 seats", "Single sign-on"] },
];

/**
 * A pricing page in gpui-bootstrap's components: a card per plan, a
 * setup progress bar, and an alert confirming the choice.
 */
export function Plans() {
  const [chosen, setChosen] = useState<string | null>(null);
  const [alert, setAlert] = useState(false);

  function choose(name: string) {
    setChosen(name);
    setAlert(true);
  }

  return (
    <div className="size-full flex-col gap-4 p-6 bg-white">
      <bs-heading level={2}>Pick a plan</bs-heading>
      <bs-lead>Start free, upgrade when your team grows.</bs-lead>
      <bs-progress aria-label="Setup" value={chosen ? 66 : 33} label={chosen ? "2 of 3" : "1 of 3"} />
      {alert && chosen && (
        <bs-alert variant="success">
          <div className="flex-row items-center justify-between">
            <text>{`You're on ${chosen}.`}</text>
            <bs-button variant="success" outline size="small" onClick={() => setAlert(false)}>
              Dismiss
            </bs-button>
          </div>
        </bs-alert>
      )}
      <div className="flex-row gap-4">
        {PLANS.map(plan => (
          <bs-card key={plan.name} title={plan.name} className="flex-1">
            <div className="flex-col gap-2">
              {plan.popular && <bs-badge variant="warning" pill>Popular</bs-badge>}
              <text className="text-xl font-bold">{plan.price}</text>
              <ul className="flex-col gap-1">
                {plan.features.map(f => (
                  <li key={f}>
                    <bs-muted>{f}</bs-muted>
                  </li>
                ))}
              </ul>
              <bs-button
                aria-label={`Choose ${plan.name}`}
                variant={plan.popular ? "primary" : "secondary"}
                outline={!plan.popular}
                disabled={chosen === plan.name}
                onClick={() => choose(plan.name)}
              >
                {chosen === plan.name ? "Current plan" : `Choose ${plan.name}`}
              </bs-button>
            </div>
          </bs-card>
        ))}
      </div>
    </div>
  );
}
