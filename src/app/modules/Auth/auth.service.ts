import { OTPPurpose, Provider, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import httpStatus from 'http-status';
import { Secret } from 'jsonwebtoken';
import config from '../../../config';
import { otpEmail } from '../../../emails/otpEmail';
import ApiError from '../../../errors/ApiErrors';
import { generateRandomCode } from '../../../helpars/generateCode';
import { jwtHelpers } from '../../../helpars/jwtHelpers';
import {
  comparePassword,
  hashPassword,
} from '../../../helpars/passwordHelpers';
import prisma from '../../../shared/prisma';
import { ForgetPasswordPayload, OTPVerifyPayload } from './auth.interface';
import sendEmailWithBrevo from '../../../helpars/emailSender/sendEmailWithBrevo';
import { stripe } from '../../utils/stripe';

// signup
const signupToDb = async (payload: any) => {
  const existingUser = await prisma.user.findUnique({
    where: { email: payload.email },
  });

  if (existingUser) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'User with this email already exists',
    );
  }

  if (!payload.email || !payload.password) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Email and Password are required',
    );
  }

  // stripe customer
  const stripeCustomer = await stripe.customers.create({
    email: payload.email,
    name: `${payload.firstName || ''} ${payload.lastName || ''}`.trim(),
    metadata: {
      signupSource: 'web', // optional: helps you track signups
    },
  });

  if (!stripeCustomer.id) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Failed to create a Stripe customer',
    );
  }
  // stripe customer

  // Hash the password
  const hashedPassword = await bcrypt.hash(payload.password, 12);
  const code = generateRandomCode(6);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

  const { user, otp } = await prisma.$transaction(async tx => {
    const user = await tx.user.create({
      data: {
        firstName: payload.firstName || '',
        lastName: payload.lastName || '',
        email: payload.email,
        password: hashedPassword,
        stripeCustomerId: stripeCustomer.id,
      },
    });

    const otp = await tx.oTP.create({
      data: {
        userId: user.id,
        code,
        email: user.email!,
        purpose: OTPPurpose.EMAIL_VERIFICATION,
        expiresAt,
      },
    });

    const { password, ...rest } = user;
    return { user: rest, otp };
  });

  // Send verification email
  const html = otpEmail(otp.code, user.email!);
  await sendEmailWithBrevo(user.email!, 'Verify Your Email Address', html);

  return { user, otp };
};




// login
const loginUser = async (payload: {
  email: string;
  password: string;
  keepMeLogin: boolean;
}) => {
  const userData = await prisma.user.findUnique({
    where: {
      email: payload.email,
    },
  });
  if (!userData) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found with this email');
  }
  if (userData.provider !== Provider.EMAIL) {
    throw new ApiError(400, `Please login with your google account`);
  }
  if (userData.status === UserStatus.INACTIVE) {
    throw new ApiError(httpStatus.FORBIDDEN, 'Your account is Suspended');
  }
  if (!payload.password || !userData?.password) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'User does not have a password set',
    );
  }
  const isCorrectPassword: boolean = await bcrypt.compare(
    payload.password,
    userData.password,
  );

  if (!isCorrectPassword) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Password is incorrect');
  }

  if (userData?.isVerified === false) {
    const code = generateRandomCode(6);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const otp = await prisma.oTP.create({
      data: {
        userId: userData.id,
        code,
        email: userData.email as string,
        purpose: OTPPurpose.EMAIL_VERIFICATION,
        expiresAt,
      },
    });

    // Clean up expired OTPs
    // await prisma.oTP.deleteMany({
    //   where: {
    //     expiresAt: { lt: new Date() },
    //   },
    // });

    // Send verification email
    const html = otpEmail(otp.code, userData.email!);
    await sendEmailWithBrevo(
      userData.email!,
      'Verify Your Email Address',
      html,
    );
    return {
      email: userData.email,
      isVerified: userData.isVerified,
    };
  } else {
    const accessToken = jwtHelpers.generateToken(
      {
        id: userData.id,
        email: userData.email,
        role: userData.role,
      },
      config.jwt.access_secret as Secret,
      config.jwt.access_expires_in as string,
    );

    let refreshToken;

    if (payload.keepMeLogin) {
      refreshToken = jwtHelpers.generateToken(
        {
          id: userData.id,
          role: userData.role,
        },
        config.jwt.refresh_secret as Secret,
        config.jwt.refresh_expires_in as string,
      );
    } else {
      refreshToken = jwtHelpers.generateToken(
        {
          id: userData.id,
          role: userData.role,
        },
        config.jwt.refresh_secret as Secret,
        config.jwt.refresh_expires_in as string,
      );
    }

    return {
      isVerified: userData.isVerified,
      accessToken,
      refreshToken,
      keepMeLogin: payload.keepMeLogin,
    };
  }
};

const getMe = async (id: string) => {
  const result = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      profileImage: true,
      role: true,
      status: true,
      isVerified: true,
      provider: true,
    },
  });

  return result;
};

const googleLoginWithNextAuth = async (data: any) => {
  const user = await prisma.user.upsert({
    where: { email: data.email },
    update: {
      firstName: data.name.split(' ')[0],
      lastName: data.name.split(' ').slice(1).join(' ') || '',
      profileImage: data.profileImage,
      provider: Provider.GOOGLE,
      isVerified: true,
    },
    create: {
      email: data.email,
      firstName: data.name.split(' ')[0],
      lastName: data.name.split(' ').slice(1).join(' ') || '',
      profileImage: data.profileImage,
      provider: Provider.GOOGLE,
      isVerified: true,
    },
  });

  if (user.status === UserStatus.INACTIVE) {
    throw new ApiError(httpStatus.FORBIDDEN, 'Your account is Suspended');
  }

  if (user.provider !== Provider.GOOGLE) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Please login with your ${user.provider} account`,
    );
  }

  const accessToken = jwtHelpers.generateToken(
    {
      id: user.id,
      email: user.email,
      role: user.role,
    },
    config.jwt.access_secret as Secret,
    config.jwt.access_expires_in as string,
  );

  const refreshToken = jwtHelpers.generateToken(
    {
      id: user.id,
      email: user.email,
      role: user.role,
    },
    config.jwt.refresh_secret as Secret,
    config.jwt.refresh_expires_in as string,
  );

  return { isValid: true, isVerified: true, accessToken, refreshToken, user };
};

// change password
const changePassword = async (
  id: string,
  newPassword: string,
  oldPassword: string,
) => {
  if (!oldPassword) {
    throw new ApiError(httpStatus.FORBIDDEN, 'Old Password is required');
  }

  if (!newPassword) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'New Password is required');
  }

  const userData = await prisma.user.findUnique({
    where: { id },
  });

  if (!userData) {
    throw new ApiError(httpStatus.NOT_FOUND, 'No record found with this email');
  }

  if (userData.provider !== Provider.EMAIL) {
    throw new ApiError(400, `Please login with your ${userData.provider}`);
  }

  const isCorrectPassword = await comparePassword(
    oldPassword,
    userData.password as string,
  );

  if (!isCorrectPassword) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Incorrect old password!');
  }

  const hashedPassword = await hashPassword(newPassword);

  await prisma.user.update({
    where: {
      id: userData?.id,
    },
    data: {
      password: hashedPassword,
    },
  });

  return;
};

const forgetPassword = async (payload: ForgetPasswordPayload) => {
  const { email } = payload;

  // Check if user exists
  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    throw new ApiError(
      httpStatus.NOT_FOUND,
      'User not found with this email address',
    );
  }
  if (user.provider !== Provider.EMAIL) {
    throw new ApiError(400, `Please login with your ${user.provider}`);
  }

  // Check if user account is active
  if (user.status !== UserStatus.ACTIVE) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'User account is not active');
  }

  // Generate OTP for password reset
  const code = generateRandomCode(6);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  const otp = await prisma.oTP.create({
    data: {
      userId: user.id,
      code,
      email: user.email!,
      purpose: OTPPurpose.PASSWORD_RESET,
      expiresAt,
    },
  });

  // Clean up expired OTPs
  // await prisma.oTP.deleteMany({
  //   where: {
  //     expiresAt: { lt: new Date() },
  //   },
  // });

  // Send verification email
  const html = otpEmail(otp.code, user.email!);
  await sendEmailWithBrevo(user.email!, 'Reset your password', html);

  return {
    email: user.email,
    role: user.role,
    provider: user.provider,
    purpose: otp.purpose,
    status: user.status,
    isVerified: user.isVerified,
    expiresAt: otp?.expiresAt,
  };
};

// reset password
const resetPassword = async (payload: {
  email: string;
  token: string;
  password: string;
}) => {
  const userData = await prisma.user.findUnique({
    where: {
      email: payload.email,
      status: UserStatus.ACTIVE,
    },
  });

  if (!userData) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
  }

  const isValidToken = jwtHelpers.verifyToken(
    payload.token,
    config.jwt.access_secret as Secret,
  );

  if (!isValidToken) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Invalid or expired token');
  }

  // hash password
  const hashedPassword = await hashPassword(payload.password);
  // update into database
  await prisma.user.update({
    where: {
      email: payload.email,
    },
    data: {
      password: hashedPassword,
    },
  });
};

//refresh token
const refreshToken = async (refreshToken: string) => {
  const decodedToken = jwtHelpers.verifyToken(
    refreshToken,
    config.jwt.refresh_secret as Secret,
  );

  if (!decodedToken) {
    throw new ApiError(
      httpStatus.FORBIDDEN,
      'Refresh token expired or invalid',
    );
  }

  const user = await prisma.user.findUnique({
    where: {
      id: decodedToken.id,
    },
  });

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
  }

  const accessToken = jwtHelpers.generateToken(
    {
      id: user.id,
      email: user.email,
      role: user.role,
    },
    config.jwt.access_secret as Secret,
    config.jwt.access_expires_in as string,
  );

  return { accessToken };
};

const userStatusUpdate = async (id: string, status: UserStatus) => {
  const user = await prisma.user.findUnique({
    where: { id },
  });

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
  }

  const updatedUser = await prisma.user.update({
    where: { id },
    data: { status },
  });

  return updatedUser;
};

const generateOTP = async (
  email: string,
  purpose: OTPPurpose,
): Promise<{ id: string }> => {
  // First, find the user by email
  const user = await prisma.user.findUnique({
    where: { email: email },
  });

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
  }

  // Delete any existing unused OTPs for this user/purpose
  // await prisma.oTP.deleteMany({
  //   where: {
  //     expiresAt: { lt: new Date() },
  //   },
  // });

  // Generate new OTP code
  const code = generateRandomCode(6);

  // Set expiration time (10 minutes from now)
  const expiresAt = new Date();
  expiresAt.setMinutes(expiresAt.getMinutes() + 10);

  // Create new OTP
  const otp = await prisma.oTP.create({
    data: {
      email: user.email!,
      code,
      userId: user.id,
      purpose,
      expiresAt,
    },
  });

  // Here you would typically send the OTP via email
  const html = otpEmail(otp.code, user.email!);
  await sendEmailWithBrevo(user.email!, 'Reset Password', html);

  return { id: otp.id };
};

const verifyOTP = async (payload: OTPVerifyPayload) => {
  const { email, code, purpose } = payload;
  // First, find the user by email
  const user = await prisma.user.findUnique({
    where: { email: email },
  });

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
  }

  // Find the valid OTP for this user
  const otp = await prisma.oTP.findFirst({
    where: {
      userId: user.id,
      code,
      purpose,
      used: false,
      expiresAt: { gt: new Date() },
    },
  });

  if (!otp) {
    return { isValid: false, user };
  }

  // Mark OTP as used
  await prisma.oTP.update({
    where: { id: otp.id },
    data: { used: true },
  });

  if (purpose === OTPPurpose.EMAIL_VERIFICATION) {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        isVerified: true,
      },
    });
    const accessToken = jwtHelpers.generateToken(
      {
        id: user.id,
        email: user.email,
        role: user.role,
      },
      config.jwt.access_secret as Secret,
      config.jwt.access_expires_in as string,
    );

    const refreshToken = jwtHelpers.generateToken(
      {
        id: user.id,
        email: user.email,
        role: user.role,
      },
      config.jwt.refresh_secret as Secret,
      config.jwt.refresh_expires_in as string,
    );

    return { isValid: true, isVerified: true, accessToken, refreshToken, user };
  } else {
    const resetPasswordToken = jwtHelpers.generateToken(
      {
        id: user.id,
        email: user.email,
        role: user.role,
      },
      config.jwt.access_secret as Secret,
      config.jwt.access_expires_in as string,
    );

    return {
      isValid: true,
      isVerified: false,
      resetPasswordToken,
      email,
      user,
    };
  }
};

const resendOTP = async (payload: { email: string; purpose: OTPPurpose }) => {
  // First, find the user by email
  const user = await prisma.user.findUnique({
    where: { email: payload?.email, status: UserStatus.ACTIVE },
  });

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
  }

  // Delete any existing unused OTPs for this user/purpose (both expired and unexpired)
  // await prisma.oTP.deleteMany({
  //   where: {
  //     expiresAt: { lt: new Date() },
  //   },
  // });

  // Generate new OTP code
  const code = generateRandomCode(6);

  // Set expiration time (10 minutes from now)
  const expiresAt = new Date();
  expiresAt.setMinutes(expiresAt.getMinutes() + 10);

  // Create new OTP
  const otp = await prisma.oTP.create({
    data: {
      userId: user.id,
      code,
      email: user.email!,
      purpose: OTPPurpose.EMAIL_VERIFICATION,
      expiresAt,
    },
  });

  const html = otpEmail(otp.code, user.email!);
  await sendEmailWithBrevo(user.email!, 'Verify Your Email Address', html);

  return {
    email: user.email,
    role: user.role,
    provider: user.provider,
    status: user.status,
    isVerified: user.isVerified,
    expiresAt: otp?.expiresAt,
  };
};

export const AuthServices = {
  signupToDb,
  loginUser,
  getMe,
  googleLoginWithNextAuth,
  changePassword,
  forgetPassword,
  resetPassword,
  refreshToken,
  userStatusUpdate,
  generateOTP,
  verifyOTP,
  resendOTP,
};
