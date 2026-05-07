import cors from "cors";
import express, { Application, NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import router from "./app/routes";
import path from 'path';
import globalErrorHandler from "./app/middlewares/globalErrorHandler";
import { cancelTemplate } from "./lib/stripe/cancelTemplete";
import { PaymentService } from "./app/modules/Payment/payment.service";
const app: Application = express();

// app.post(
//   "/api/v1/payments/webhook",
//   express.raw({ type: "application/json" }),
//   StripeWebHook
// );

app.use(
  cors({
    origin: [
      "http://localhost:3001",
      "http://localhost:3000",
      "http://172.252.13.78:3014",
      "http://172.252.13.78:3003",
      "https://davidokey.vercel.app",
      "http://206.162.244.131:3132",
      "http://206.162.244.142:3003",
      "https://family-memories.com",
    ],
    credentials: true,
  })
);

//parser
// app.use(express.json());
app.use(express.json({ limit: "500mb" }));
app.use(express.urlencoded({ limit: "500mb", extended: true }));

app.get("/", (req: Request, res: Response) => {
  res.send({
    Message: "The server is running. . .",
  });
});


app.use("/payment-success", async (req: Request, res: Response) => {
  const { session_id: sessionId, userId } = req.query;
  // const htmlTemplate = await paymentSuccessTemplate(
  //   sessionId as string,
  //   userId as string,
  // );
  // res.send(htmlTemplate);

   await PaymentService.handlePaymentSuccess(sessionId as string, userId as string, res);
});

app.use("/cancel", (req: Request, res: Response) => {
  res.send(cancelTemplate());
});

app.use("/api/v1", router);

app.use(globalErrorHandler);
app.use('/upload', express.static(path.join(__dirname, 'app', 'upload')));
app.use((req: Request, res: Response, next: NextFunction) => {
  res.status(httpStatus.NOT_FOUND).json({
    success: false,
    message: "API NOT FOUND!",
    error: {
      path: req.originalUrl,
      message: "Your requested path is not found!",
    },
  });
});

export default app;
