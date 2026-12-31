// Where the plan cards send orders: the /order form on my.scangov.com.
// Empty means off, and the cards keep their Stripe payment links. To launch,
// set the fallback to 'https://my.scangov.com' once orders_enabled is on there.
// To try it locally: ORDERS_URL=http://localhost:3333 npm run build
export default { url: process.env.ORDERS_URL || '' };
