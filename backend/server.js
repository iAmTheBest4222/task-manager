
const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');
const cors = require('cors');

require('dotenv').config();

const app = express();

app.use(cors({
  origin: [
    'http://localhost:3000',
    process.env.FRONTEND_URL
  ].filter(Boolean)
}));

app.use(express.json());

let client;
let db;
let connectionPromise;

const connectDB = async () => {
  if (db) return db;

  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not configured');
  }

  if (!connectionPromise) {
    connectionPromise = (async () => {
      client = new MongoClient(process.env.MONGODB_URI);
      await client.connect();
      db = client.db('taskmanager');
      console.log('MongoDB connected');
      return db;
    })().catch(error => {
      connectionPromise = null;
      client = null;
      throw error;
    });
  }

  return connectionPromise;
};

const getObjectId = (id) => {
  if (!ObjectId.isValid(id) || String(new ObjectId(id)) !== id) {
    return null;
  }
  return new ObjectId(id);
};

// Health check
app.get('/api/health', async (req, res) => {
  try {
    await connectDB();
    res.json({
      status: 'OK',
      database: 'connected',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Health check failed:', error.message);
    res.status(500).json({
      status: 'ERROR',
      database: 'disconnected'
    });
  }
});

// Get all tasks
app.get('/api/tasks', async (req, res) => {
  try {
    const database = await connectDB();
    const tasks = await database.collection('tasks')
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    res.json(tasks);
  } catch (error) {
    console.error('Fetch tasks failed:', error.message);
    res.status(500).json({ message: 'Error fetching tasks' });
  }
});

// Get one task
app.get('/api/tasks/:id', async (req, res) => {
  try {
    const id = getObjectId(req.params.id);
    if (!id) return res.status(400).json({ message: 'Invalid task ID' });

    const database = await connectDB();
    const task = await database.collection('tasks').findOne({ _id: id });

    if (!task) return res.status(404).json({ message: 'Task not found' });

    res.json(task);
  } catch (error) {
    console.error('Fetch task failed:', error.message);
    res.status(500).json({ message: 'Error fetching task' });
  }
});

// Create task
app.post('/api/tasks', async (req, res) => {
  try {
    const { title, description } = req.body;

    if (!title || !description) {
      return res.status(400).json({
        message: 'Title and description are required'
      });
    }

    const database = await connectDB();

    const task = {
      title,
      description,
      status: 'pending',
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await database.collection('tasks').insertOne(task);
    task._id = result.insertedId;

    res.status(201).json(task);
  } catch (error) {
    console.error('Create task failed:', error.message);
    res.status(500).json({ message: 'Error creating task' });
  }
});

// Update task
app.put('/api/tasks/:id', async (req, res) => {
  try {
    const id = getObjectId(req.params.id);
    if (!id) return res.status(400).json({ message: 'Invalid task ID' });

    const { title, description, status } = req.body;

    if (!title || !description) {
      return res.status(400).json({
        message: 'Title and description are required'
      });
    }

    const allowedStatuses = ['pending', 'in-progress', 'completed'];

    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const database = await connectDB();

    const result = await database.collection('tasks').updateOne(
      { _id: id },
      {
        $set: {
          title,
          description,
          status: status || 'pending',
          updatedAt: new Date()
        }
      }
    );

    if (!result.matchedCount) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const updatedTask = await database.collection('tasks').findOne({ _id: id });
    res.json(updatedTask);
  } catch (error) {
    console.error('Update task failed:', error.message);
    res.status(500).json({ message: 'Error updating task' });
  }
});

// Delete task
app.delete('/api/tasks/:id', async (req, res) => {
  try {
    const id = getObjectId(req.params.id);
    if (!id) return res.status(400).json({ message: 'Invalid task ID' });

    const database = await connectDB();
    const result = await database.collection('tasks').deleteOne({ _id: id });

    if (!result.deletedCount) {
      return res.status(404).json({ message: 'Task not found' });
    }

    res.json({ message: 'Task deleted successfully' });
  } catch (error) {
    console.error('Delete task failed:', error.message);
    res.status(500).json({ message: 'Error deleting task' });
  }
});

// Local development only
if (require.main === module) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;
