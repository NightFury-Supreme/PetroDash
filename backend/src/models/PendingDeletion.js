const mongoose = require('mongoose');

const pendingDeletionSchema = new mongoose.Schema({
  resourceType: {
    type: String,
    enum: ['server', 'user'],
    required: true
  },
  panelId: {
    type: Number,
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now,
    expires: '30d'
  }
});

module.exports = mongoose.model('PendingDeletion', pendingDeletionSchema);
