import httpStatus from 'http-status';
import QRCode from 'qrcode';
import AppError from '../../../errors/AppError';
import QueryBuilder from '../../../builder/QueryBuilder';
import { UserRole } from '@prisma/client';
import ApiError from '../../../errors/ApiErrors';
import { stripe } from '../../utils/stripe';
import config from '../../../config';
import prisma from '../../../shared/prisma';

// const getAllPayments = async (query: Record<string, any>) => {
//   const paymentQuery = new QueryBuilder<typeof prisma.payment>(
//     prisma.payment,
//     query,
//   );
//   const result = await paymentQuery
//     .search([
//       'user.firstName',
//       'user.lastName',
//       'user.email',
//       'product.title',
//       'stripePaymentId',
//       'stripeSessionId',
//     ])
//     .filter()
//     .sort()
//     .customFields({
//       id: true,
//       amount: true,
//       userId: true,
//       paymentMethodType: true,
//       createdAt: true,
//       status: true,
//       stripeCustomerId: true,
//       stripePaymentId: true,
//       stripeSessionId: true,
//       user: {
//         select: {
//           firstName: true,
//           lastName: true,
//           email: true,
//         },
//       },
//     })
//     .exclude()
//     .paginate()
//     .execute();
//   return result;
// };

// const singleTransactionHistory = async (query: {
//   id: string;
//   userId?: string;
// }) => {
//   const result = await prisma.payment.findUnique({
//     where: query,
//     select: {
//       id: true,
//       amount: true,
//       userId: true,
//       paymentMethodType: true,
//       createdAt: true,
//       stripeCustomerId: true,
//       stripePaymentId: true,
//       stripeSessionId: true,
//       currency: true,
//       status: true,

//       user: {
//         select: {
//           firstName: true,
//           lastName: true,
//           email: true,
//         },
//       },
//     },
//   });
//   if (!result) {
//     throw new AppError(httpStatus.NOT_FOUND, 'Transaction history not found');
//   }
//   return result;
// };
// const singleTransactionHistoryBySessionId = async (query: {
//   stripeSessionId: string;
//   userId?: string;
// }) => {
//   const result = await prisma.payment.findUnique({
//     where: query,
//     select: {
//       id: true,
//       amount: true,
//       userId: true,
//       paymentMethodType: true,
//       createdAt: true,
//       stripeCustomerId: true,
//       stripePaymentId: true,
//       stripeSessionId: true,
//       currency: true,
//       status: true,

//       user: {
//         select: {
//           firstName: true,
//           lastName: true,
//           email: true,
//         },
//       },
//     },
//   });
//   if (!result) {
//     throw new AppError(httpStatus.NOT_FOUND, 'Transaction history not found');
//   }
//   return result;
// };

const cancelPayment = async (id: string, userId: string, role: UserRole) => {
  return await prisma.payment.update({
    where: {
      id,
      ...(role !== UserRole.SUPER_ADMIN && { userId }),
    },
    data: {
      status: 'CANCELED',
    },
  });
};

const createPayment = async (
  userId: string,
  payload: {
    amount: number;
    userId: string;
    quantity: number;
  },
) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      stripeCustomerId: true,
      email: true,
      firstName: true,
      lastName: true,
      orders: { select: { id: true, status: true } },
    },
  });

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
  }

  let customerId = user.stripeCustomerId;
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: user.email,
      name: `${user.firstName || ''} ${user.lastName || ''}`.trim(),
      metadata: { signupSource: 'web' },
    });

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { stripeCustomerId: customer.id },
    });

    customerId = updated.stripeCustomerId;
  }

  // ✅ Create line items
  const baseOrderCount = user.orders?.length || 0;

  const lineItems = Array.from({ length: payload.quantity }).map(
    (_, index) => ({
      price_data: {
        currency: 'usd',
        product_data: {
          name: `Memorial Medallion #${baseOrderCount + index + 1}`,
          description: 'Personalized QR Medallion',
        },
        unit_amount: Math.round(payload.amount * 100),
      },
      quantity: 1,
    }),
  );

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ['card'],
    mode: 'payment',
    customer: customerId!,
    line_items: lineItems,
    success_url: `${config?.base_url_server}/payment-success?session_id={CHECKOUT_SESSION_ID}&userId=${userId}&amount=${payload.amount}`,
    cancel_url: `${config?.base_url_server}/cancel`,
    metadata: {
      userId,
      amount: String(payload.amount),
      quantity: String(payload.quantity),
    },
  });

  return { url: session.url };
};

// const handlePaymentSuccess = async (sessionId: string, userId: string) => {
//   const session = await stripe.checkout.sessions.retrieve(sessionId, {
//     expand: ['payment_intent'],
//   });

//   if (session.payment_status !== 'paid') {
//     throw new Error('Payment not completed');
//   }

//   const user = await prisma.user.findUnique({
//     where: { id: userId },
//     select: { orders: { select: { id: true } } },
//   });

//   if (!user) {
//     throw new Error('User not found');
//   }
//   const baseOrderCount = user.orders?.length || 0;

//   // Extract values safely from Stripe session
//   const quantity = Number(session.metadata?.quantity || 1);
//   const totalAmount = session.amount_total ? session.amount_total / 100 : 0; // Stripe stores in cents
//   const perItemAmount = totalAmount / quantity;

//   // ✅ Save payment
//   const payment = await prisma.payment.create({
//     data: {
//       stripePaymentIntentId:
//         typeof session.payment_intent === 'string'
//           ? session.payment_intent
//           : (session.payment_intent as any).id, // fallback if expanded
//       user: { connect: { id: userId } },
//       stripeCustomerId: session.customer as string,
//       amount: totalAmount,
//       currency: session.currency?.toUpperCase() || 'USD',
//       status: 'SUCCESS',
//     },
//   });

//   // ✅ Save related orders
//   await prisma.order.createMany({
//     data: Array.from({ length: quantity }).map((_, index) => ({
//       userId,
//       amount: perItemAmount,
//       status: 'COMPLETED',
//       paymentId: payment.id, // link order → payment
//       orderNo: `${Date.now()}- #${baseOrderCount + index + 1}`, // optional unique order number
//     })),
//   });

//   return { message: 'Payment processed successfully' };
// };

const handlePaymentSuccess = async (
  sessionId: string,
  userId: string,
  res: any,
) => {
  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ['payment_intent'],
  });

  if (session.payment_status !== 'paid') {
    throw new Error('Payment not completed');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { orders: { select: { id: true } } },
  });

  if (!user) {
    throw new Error('User not found');
  }

  const baseOrderCount = user.orders?.length || 0;
  const quantity = Number(session.metadata?.quantity || 1);
  const totalAmount = session.amount_total ? session.amount_total / 100 : 0;
  const perItemAmount = totalAmount / quantity;

  // ✅ Save payment
  const payment = await prisma.payment.create({
    data: {
      stripePaymentIntentId:
        typeof session.payment_intent === 'string'
          ? session.payment_intent
          : (session.payment_intent as any).id,
      user: { connect: { id: userId } },
      stripeCustomerId: session.customer as string,
      amount: totalAmount,
      currency: session.currency?.toUpperCase() || 'USD',
      status: 'SUCCESS',
    },
  });

  // ✅ Create orders with QR codes
  const ordersData = await Promise.all(
    Array.from({ length: quantity }).map(async (_, index) => {
      const orderNo = `${
        typeof session.payment_intent === 'string'
          ? session.payment_intent
          : (session.payment_intent as any).id
      }-${baseOrderCount + index + 1}`;
      const qrCodeUrl = `${config.base_url_client}/dashboard/memorial/${orderNo}`;

      // Generate QR code (Base64 PNG string)
      const qrCode = await QRCode.toDataURL(qrCodeUrl);

      return {
        userId,
        amount: perItemAmount,
        status: 'COMPLETED',
        paymentId: payment.id,
        orderNo,
        qrCode, // store QR code in DB
      };
    }),
  );

  await prisma.order.createMany({ data: ordersData });

  // ✅ Redirect to frontend success page
  res.redirect(
    `${config.base_url_client}/dashboard/payment-success?session_id=${sessionId}&userId=${userId}`,
  );
};

const getAllOrders = async (searchTerm: string, page: number, limit: number) => {
  const where: any = {};
  if (searchTerm) {
    where.OR = [
      { orderNo: { contains: searchTerm, mode: 'insensitive' } },
      { user: { email: { contains: searchTerm, mode: 'insensitive' } } },
      { user: { firstName: { contains: searchTerm, mode: 'insensitive' } } },
      { user: { lastName: { contains: searchTerm, mode: 'insensitive' } } },
    ];
  }

  const [data, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      include: { user: { select: { email: true } } },
    }),
    prisma.order.count({ where }),
  ]);

  return {
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
    data: data,
  };
};


const getAllPayments = async (searchTerm: string, page: number, limit: number) => {
  const where: any = {};
  if (searchTerm) {
    where.OR = [
      { user: { email: { contains: searchTerm, mode: 'insensitive' } } },
      { user: { firstName: { contains: searchTerm, mode: 'insensitive' } } },
      { user: { lastName: { contains: searchTerm, mode: 'insensitive' } } },
    ];
  }

  const [data, total] = await prisma.$transaction([
    prisma.payment.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      include: { user: { select: { email: true } } },
    }),
    prisma.payment.count({ where }),
  ]);

  return {
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
    data: data,
  };
};


export const PaymentService = {
  createPayment,
  cancelPayment,
  handlePaymentSuccess,
  getAllPayments,
  getAllOrders
};
