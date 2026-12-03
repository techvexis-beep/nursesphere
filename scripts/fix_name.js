const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function fixName() {
  try {
    const user = await prisma.user.findUnique({
      where: { email: 'dkopkam@gmail.com' }
    });
    
    if (!user) {
      console.log('User not found with email: dkopkam@gmail.com');
      return;
    }
    
    console.log('Found user:', {
      id: user.id,
      email: user.email,
      currentFirstName: user.firstName,
      currentLastName: user.lastName
    });
    
    await prisma.user.update({
      where: { id: user.id },
      data: { firstName: 'KOPKAM', lastName: 'WISDOM' }
    });
    
    console.log('Successfully updated user name to: KOPKAM WISDOM');
    
    // Verify
    const updated = await prisma.user.findUnique({
      where: { email: 'dkopkam@gmail.com' }
    });
    
    console.log('Verified updated user:', {
      firstName: updated.firstName,
      lastName: updated.lastName
    });
    
    await prisma.$disconnect();
  } catch (error) {
    console.error('Error fixing name:', error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

fixName();