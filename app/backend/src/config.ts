import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name} in .env`);
  return value;
}

export const config = {
  jwtSecret: required("JWT_SECRET"),
  port: Number(process.env.PORT ?? 4000),
  clientUrl: process.env.CLIENT_URL ??  "https://frontend-zeta-ten-h3y7a2kz0r.vercel.app",
  isProduction: process.env.NODE_ENV === "production",
};
