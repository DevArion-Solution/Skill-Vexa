import Stripe from "stripe";
import { config } from "../config.js";
import { inTransaction, pool } from "../db.js";
import { HttpError } from "../errors.js";

const priceKeys = {
  monthly: "STRIPE_PRICE_MONTHLY",
  quarterly: "STRIPE_PRICE_QUARTERLY",
  annual: "STRIPE_PRICE_ANNUAL",
  lifetime: "STRIPE_PRICE_LIFETIME",
};
let stripeClient;

function getStripe() {
  if (!config.STRIPE_SECRET_KEY) {
    throw new HttpError(503, "Stripe payments are not configured.", "STRIPE_NOT_CONFIGURED");
  }
  if (!stripeClient) stripeClient = new Stripe(config.STRIPE_SECRET_KEY, { timeout: 10_000 });
  return stripeClient;
}

function configuredPrice(planId) {
  const key = priceKeys[planId];
  if (!key) throw new HttpError(400, "Choose a valid billing plan.", "INVALID_PLAN");
  const price = config[key];
  if (!price) throw new HttpError(503, `The ${planId} Stripe price is not configured.`, "STRIPE_PRICE_NOT_CONFIGURED");
  return price;
}

export async function createCheckoutSession(userId, planId) {
  const stripe = getStripe();
  const priceId = configuredPrice(planId);
  const current = await pool.query("SELECT status, plan_id FROM subscriptions WHERE user_id = $1", [userId]);
  if (current.rowCount && ["active", "trialing", "past_due"].includes(current.rows[0].status)) {
    throw new HttpError(409, "An active subscription already exists. Manage it from Billing settings.", "SUBSCRIPTION_EXISTS");
  }

  const customerId = await inTransaction(async (client) => {
    const result = await client.query("SELECT id, email, full_name, stripe_customer_id FROM users WHERE id = $1 FOR UPDATE", [userId]);
    const user = result.rows[0];
    if (!user) throw new HttpError(404, "Account not found.", "USER_NOT_FOUND");
    if (user.stripe_customer_id) return user.stripe_customer_id;
    const customer = await stripe.customers.create({
      email: user.email,
      name: user.full_name,
      metadata: { userId: user.id },
    }, { idempotencyKey: `skillvexa-customer-${user.id}` });
    await client.query("UPDATE users SET stripe_customer_id = $1, updated_at = now() WHERE id = $2", [customer.id, user.id]);
    return customer.id;
  });

  const mode = planId === "lifetime" ? "payment" : "subscription";
  const metadata = { userId, planId, priceId };
  const session = await stripe.checkout.sessions.create({
    mode,
    customer: customerId,
    client_reference_id: userId,
    line_items: [{ price: priceId, quantity: 1 }],
    metadata,
    ...(mode === "subscription" ? { subscription_data: { metadata } } : {}),
    allow_promotion_codes: true,
    success_url: new URL("/admin/settings/billing?checkout=success", config.FRONTEND_URL).toString(),
    cancel_url: new URL("/pricing?checkout=cancelled", config.FRONTEND_URL).toString(),
  }, { idempotencyKey: `skillvexa-checkout-${userId}-${planId}-${Math.floor(Date.now() / 30_000)}` });
  if (!session.url) throw new HttpError(502, "Stripe did not return a checkout URL.", "STRIPE_CHECKOUT_FAILED");
  return { url: session.url };
}

export async function createBillingPortalSession(userId) {
  const stripe = getStripe();
  const result = await pool.query("SELECT stripe_customer_id FROM users WHERE id = $1", [userId]);
  if (!result.rowCount) throw new HttpError(404, "Account not found.", "USER_NOT_FOUND");
  if (!result.rows[0].stripe_customer_id) {
    throw new HttpError(404, "No Stripe billing account is linked yet.", "BILLING_ACCOUNT_NOT_FOUND");
  }
  const session = await stripe.billingPortal.sessions.create({
    customer: result.rows[0].stripe_customer_id,
    return_url: new URL("/admin/settings/billing", config.FRONTEND_URL).toString(),
  });
  return { url: session.url };
}

export async function getBillingSummary(userId) {
  const [subscription, payments] = await Promise.all([
    pool.query(
      `SELECT plan_id, stripe_price_id, status, current_period_end, cancel_at_period_end, updated_at
       FROM subscriptions WHERE user_id = $1`,
      [userId],
    ),
    pool.query(
      `SELECT id, amount_paid, currency, status, hosted_invoice_url, invoice_pdf, paid_at, created_at
       FROM billing_payments WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [userId],
    ),
  ]);
  const row = subscription.rows[0];
  return {
    subscription: row ? {
      planId: row.plan_id,
      priceId: row.stripe_price_id,
      status: row.status,
      currentPeriodEnd: row.current_period_end,
      cancelAtPeriodEnd: row.cancel_at_period_end,
      updatedAt: row.updated_at,
    } : null,
    payments: payments.rows.map((payment) => ({
      id: payment.id,
      amountPaid: payment.amount_paid,
      currency: payment.currency,
      status: payment.status,
      invoiceUrl: payment.hosted_invoice_url,
      invoicePdf: payment.invoice_pdf,
      paidAt: payment.paid_at,
      createdAt: payment.created_at,
    })),
  };
}

export async function hasActivePaidSubscription(userId) {
  const result = await pool.query(
    `SELECT EXISTS (
       SELECT 1 FROM subscriptions
       WHERE user_id = $1 AND status = 'active'
         AND ((plan_id = 'lifetime' AND current_period_end IS NULL) OR current_period_end > now())
     ) AS active`,
    [userId],
  );
  return result.rows[0].active;
}

function stripeCustomerId(value) {
  return typeof value === "string" ? value : value?.id || null;
}

async function findUserForStripeObject(client, metadata, customer) {
  if (typeof metadata?.userId === "string") {
    const result = await client.query("SELECT id FROM users WHERE id = $1", [metadata.userId]);
    if (result.rowCount) return result.rows[0].id;
  }
  if (customer) {
    const result = await client.query("SELECT id FROM users WHERE stripe_customer_id = $1", [customer]);
    if (result.rowCount) return result.rows[0].id;
  }
  return null;
}

async function upsertSubscription(client, subscription) {
  const customer = stripeCustomerId(subscription.customer);
  const userId = await findUserForStripeObject(client, subscription.metadata, customer);
  if (!userId) return;
  const planId = subscription.metadata?.planId;
  if (!Object.hasOwn(priceKeys, planId)) throw new HttpError(400, "Stripe subscription has invalid plan metadata.", "INVALID_STRIPE_METADATA");
  const priceId = subscription.items?.data?.[0]?.price?.id || subscription.metadata?.priceId;
  if (typeof priceId !== "string") throw new HttpError(400, "Stripe subscription is missing its price.", "INVALID_STRIPE_METADATA");
  const periodEnd = Number.isInteger(subscription.current_period_end)
    ? new Date(subscription.current_period_end * 1000)
    : null;
  await client.query(
    `INSERT INTO subscriptions(user_id, stripe_subscription_id, plan_id, stripe_price_id, status, current_period_end, cancel_at_period_end)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT(user_id) DO UPDATE SET
       stripe_subscription_id = EXCLUDED.stripe_subscription_id,
       plan_id = EXCLUDED.plan_id,
       stripe_price_id = EXCLUDED.stripe_price_id,
       status = EXCLUDED.status,
       current_period_end = EXCLUDED.current_period_end,
       cancel_at_period_end = EXCLUDED.cancel_at_period_end,
       updated_at = now()`,
    [userId, subscription.id, planId, priceId, subscription.status, periodEnd, Boolean(subscription.cancel_at_period_end)],
  );
}

async function recordInvoice(client, invoice, status) {
  const userId = await findUserForStripeObject(client, null, stripeCustomerId(invoice.customer));
  if (!userId) return;
  const paymentIntent = typeof invoice.payment_intent === "string" ? invoice.payment_intent : invoice.payment_intent?.id || null;
  await client.query(
    `INSERT INTO billing_payments(user_id, stripe_invoice_id, stripe_payment_intent_id, amount_paid, currency, status, hosted_invoice_url, invoice_pdf, paid_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT(stripe_invoice_id) DO UPDATE SET
       stripe_payment_intent_id = EXCLUDED.stripe_payment_intent_id,
       amount_paid = EXCLUDED.amount_paid,
       currency = EXCLUDED.currency,
       status = EXCLUDED.status,
       hosted_invoice_url = EXCLUDED.hosted_invoice_url,
       invoice_pdf = EXCLUDED.invoice_pdf,
       paid_at = EXCLUDED.paid_at`,
    [
      userId,
      invoice.id,
      paymentIntent,
      Math.max(0, Number(status === "paid" ? invoice.amount_paid : invoice.amount_due) || 0),
      String(invoice.currency || "usd").toLowerCase(),
      status,
      invoice.hosted_invoice_url || null,
      invoice.invoice_pdf || null,
      status === "paid" && Number.isInteger(invoice.status_transitions?.paid_at)
        ? new Date(invoice.status_transitions.paid_at * 1000)
        : status === "paid" ? new Date() : null,
    ],
  );
}

async function recordLifetimeCheckout(client, session, status = "paid") {
  const userId = await findUserForStripeObject(client, session.metadata, stripeCustomerId(session.customer));
  const planId = session.metadata?.planId;
  const priceId = session.metadata?.priceId;
  if (!userId || planId !== "lifetime" || typeof priceId !== "string") {
    throw new HttpError(400, "Stripe checkout session metadata is invalid.", "INVALID_STRIPE_METADATA");
  }
  if (status === "paid") {
    await client.query(
      `INSERT INTO subscriptions(user_id, plan_id, stripe_price_id, status, current_period_end, cancel_at_period_end)
       VALUES ($1, 'lifetime', $2, 'active', NULL, false)
       ON CONFLICT(user_id) DO UPDATE SET
         stripe_subscription_id = NULL, plan_id = 'lifetime', stripe_price_id = EXCLUDED.stripe_price_id,
         status = 'active', current_period_end = NULL, cancel_at_period_end = false, updated_at = now()`,
      [userId, priceId],
    );
  }
  const paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id || null;
  await client.query(
    `INSERT INTO billing_payments(user_id, stripe_checkout_session_id, stripe_payment_intent_id, amount_paid, currency, status, paid_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT(stripe_checkout_session_id) DO UPDATE SET
       status = EXCLUDED.status, amount_paid = EXCLUDED.amount_paid, paid_at = EXCLUDED.paid_at`,
    [userId, session.id, paymentIntent, Math.max(0, Number(session.amount_total) || 0), String(session.currency || "usd").toLowerCase(), status, status === "paid" ? new Date() : null],
  );
}

export async function processStripeWebhook(payload, signature) {
  const stripe = getStripe();
  if (!config.STRIPE_WEBHOOK_SECRET) {
    throw new HttpError(503, "Stripe webhook verification is not configured.", "STRIPE_WEBHOOK_NOT_CONFIGURED");
  }
  let event;
  try {
    event = stripe.webhooks.constructEvent(payload, signature, config.STRIPE_WEBHOOK_SECRET);
  } catch {
    throw new HttpError(400, "Stripe webhook signature is invalid.", "INVALID_STRIPE_SIGNATURE");
  }
  await inTransaction(async (client) => {
    const inserted = await client.query(
      `INSERT INTO stripe_webhook_events(event_id, event_type) VALUES ($1, $2)
       ON CONFLICT(event_id) DO NOTHING RETURNING event_id`,
      [event.id, event.type],
    );
    if (!inserted.rowCount) return;
    const object = event.data.object;
    if (event.type === "customer.subscription.created" ||
        event.type === "customer.subscription.updated" ||
        event.type === "customer.subscription.deleted" ||
        event.type === "customer.subscription.paused" ||
        event.type === "customer.subscription.resumed") {
      if (event.type === "customer.subscription.deleted") object.status = "canceled";
      await upsertSubscription(client, object);
    } else if (event.type === "invoice.paid") {
      await recordInvoice(client, object, "paid");
    } else if (event.type === "invoice.payment_failed") {
      await recordInvoice(client, object, "failed");
    } else if (
      object.mode === "payment" &&
      (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded")
    ) {
      if (event.type !== "checkout.session.completed" || object.payment_status === "paid") {
        await recordLifetimeCheckout(client, object);
      }
    } else if (event.type === "checkout.session.async_payment_failed" && object.mode === "payment") {
      await recordLifetimeCheckout(client, object, "failed");
    }
  });
  return { received: true };
}
