import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

export const addDeliveryAgent = async (req, res) => {
  try {
    const {
      fullName,
      email,
      phone,
      password,
      vehicleType
    } = req.body;

    if (!fullName?.trim() || !email?.trim() || !password) {
      return res.status(400).json({
        message: 'Full name, email and password are required'
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: 'Password must contain at least 8 characters'
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Find the authenticated manager's restaurant.
    const manager = await prisma.restaurantManager.findUnique({
      where: {
        userId: req.user.userId
      },
      include: {
        user: {
          select: {
            isActive: true
          }
        },
        restaurant: true
      }
    });

    if (!manager || !manager.user.isActive) {
      return res.status(403).json({
        message: 'Restaurant manager account or assignment not found'
      });
    }

    const existingUser = await prisma.user.findUnique({
      where: {
        email: normalizedEmail
      }
    });

    if (existingUser) {
      return res.status(409).json({
        message: 'Email is already registered'
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const agent = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          fullName: fullName.trim(),
          email: normalizedEmail,
          phone: phone?.trim() || null,
          passwordHash: hashedPassword,
          role: 'DELIVERY_AGENT',
          isActive: true
        }
      });

      return await tx.deliveryAgent.create({
        data: {
          userId: user.id,
          restaurantId: manager.restaurantId,
          vehicleType: vehicleType?.trim() || null,
          isAvailable: true
        },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
              role: true,
              isActive: true,
              createdAt: true
            }
          },
          restaurant: true
        }
      });
    });

    return res.status(201).json({
      message: 'Delivery agent created successfully',
      agent
    });

  } catch (error) {
    console.error('Add delivery agent error:', error);

    if (error.code === 'P2002') {
      return res.status(409).json({
        message: 'Email or agent assignment already exists'
      });
    }

    return res.status(500).json({
      message: 'Failed to create delivery agent'
    });
  }
};
export const getManagerAgents = async (req, res) => {
  try {
    const manager = await prisma.restaurantManager.findUnique({
      where: {
        userId: req.user.userId
      }
    });

    if (!manager) {
      return res.status(403).json({
        message: 'Manager assignment not found'
      });
    }

    const agents = await prisma.deliveryAgent.findMany({
      where: {
        restaurantId: manager.restaurantId
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            role: true,
            isActive: true,
            createdAt: true
          }
        }
      },
      orderBy: {
        id: 'desc'
      }
    });

    return res.status(200).json({
      agents
    });
  } catch (error) {
    console.error('Get manager agents error:', error);

    return res.status(500).json({
      message: 'Failed to fetch delivery agents'
    });
  }
};
