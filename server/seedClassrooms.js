import mongoose from 'mongoose';
import dotenv from 'dotenv';
import AcademicStructure from './models/AcademicStructure.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/edusync';

const seed = async () => {
    try {
        await mongoose.connect(MONGO_URI);
        console.log('Connected to MongoDB');

        const years = ['1', '2', '3', '4'];
        const branches = ['CSE', 'AIML', 'AIDS', 'ECE'];
        const section = 'A';

        let addedCount = 0;

        for (const year of years) {
            for (const branch of branches) {
                const exists = await AcademicStructure.findOne({ year, branch, section });
                if (!exists) {
                    await AcademicStructure.create({ year, branch, section, students: [] });
                    console.log(`Added: Year ${year}, Branch ${branch}, Section ${section}`);
                    addedCount++;
                } else {
                    console.log(`Skipped (Already Exists): Year ${year}, Branch ${branch}, Section ${section}`);
                }
            }
        }

        console.log(`\nSuccessfully added ${addedCount} new classrooms.`);
        process.exit(0);
    } catch (err) {
        console.error('Error seeding data:', err);
        process.exit(1);
    }
};

seed();
