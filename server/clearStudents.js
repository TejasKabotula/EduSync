import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from './models/User.js';

dotenv.config();

const clearStudents = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/edusync');
        console.log('Connected to MongoDB');

        const result = await User.deleteMany({ role: 'STUDENT' });
        console.log(`Successfully deleted ${result.deletedCount} students.`);

        process.exit(0);
    } catch (error) {
        console.error('Error clearing students:', error.message);
        process.exit(1);
    }
};

clearStudents();
