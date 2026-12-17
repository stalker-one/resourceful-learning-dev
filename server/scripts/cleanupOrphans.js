import mongoose from 'mongoose';
import Unit from '../src/legacy/models/Unit.js';
import Topic from '../src/legacy/models/Topic.js';
import SchoolSubject from '../src/legacy/models/SchoolSubject.js';

const MONGO_URI = 'mongodb://127.0.0.1:27017/test';

const cleanup = async () => {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to DB');

    // 1. Clean orphaned Units (subjectId points to non-existent Subject)
    const allSubjects = await SchoolSubject.find({}).lean();
    const validSubjectIds = new Set(allSubjects.map(s => s._id.toString()));
    
    const allUnits = await Unit.find({}).lean();
    const orphanedUnits = allUnits.filter(u => !validSubjectIds.has(u.subjectId.toString()));
    
    console.log(`Found ${orphanedUnits.length} orphaned units.`);
    if (orphanedUnits.length > 0) {
      const ids = orphanedUnits.map(u => u._id);
      await Unit.deleteMany({ _id: { $in: ids } });
      console.log('Deleted orphaned units.');
    }

    // 2. Clean orphaned Topics (unitId points to non-existent Unit)
    const validUnitsNow = await Unit.find({}).lean();
    const validUnitIds = new Set(validUnitsNow.map(u => u._id.toString()));

    const allTopics = await Topic.find({}).lean();
    const orphanedTopics = allTopics.filter(t => !validUnitIds.has(t.unitId.toString()));

    console.log(`Found ${orphanedTopics.length} orphaned topics.`);
    if (orphanedTopics.length > 0) {
      const ids = orphanedTopics.map(t => t._id);
      await Topic.deleteMany({ _id: { $in: ids } });
      console.log('Deleted orphaned topics.');
    }

    console.log('Cleanup complete.');
    process.exit(0);
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  }
};

cleanup();
