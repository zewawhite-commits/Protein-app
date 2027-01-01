/**
 * The phone apps run the same screens from inside the phone, so their requests come from these two addresses. The matching
 * "allowed" headers are in vercel.json and name these addresses only: another website's page still can't use our server.
 */
export const PHONE_APP = ['https://localhost', 'capacitor://localhost'];
/** The question a phone app's browser asks before it sends anything. The answer is in the headers. */
export function OPTIONS(): Response { return new Response(null, { status: 204 }); }
