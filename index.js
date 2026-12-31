import express from "express";
import cors from "cors";
import contactRouter from "./routes/contact.js";

const app = express();
if (process.env.TRUST_PROXY_HOPS)
  app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS));
const port = process.env.PORT || 4000;

// Allow your production domain, localhost for dev, and any Vercel preview URL
const allowedOrigins = [
  "https://pratham-kaushik.vercel.app",
  "http://localhost:5173",
  "http://localhost:3000",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:3000",
];

function corsOrigin(origin, callback) {
  // Allow requests with no origin (e.g. Postman)
  if (!origin) return callback(null, true);
  if (allowedOrigins.includes(origin)) return callback(null, origin);
  if (origin.endsWith(".vercel.app")) return callback(null, origin);
  callback(null, false);
}

app.use(
  cors({
    origin: corsOrigin,
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type"],
    credentials: false,
  }),
);

app.disable("x-powered-by");
app.use(express.json({ limit: "20kb" }));
app.use("/api/contact", contactRouter);

export default app;
if (process.env.NODE_ENV !== "test")
  app.listen(port, () => console.log("Backend running on port " + port));
