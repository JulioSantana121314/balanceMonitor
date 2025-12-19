const mongoose = require('mongoose');

const executionSchema = new mongoose.Schema({
    executionId: {
        type: Number,
        required: true,
        unique: true
    },
    timestamp: {
        type: Date,
        required: true,
        default: Date.now
    },
    status: {
        type: String,
        enum: ['pending', 'completed'],
        default: 'pending'
    },
    totalRecords: {
        type: Number,
        default: 0
    },
    recordsWithDiff: {
        type: Number,
        default: 0
    },
    recordsReviewed: {
        type: Number,
        default: 0
    },
    groups: [{
        type: String
    }],
    groupsBreakdown: [{
        grupo: String,
        totalRecords: Number,
        withDiff: Number,
        totalDiff: Number
    }],
    metadata: {
        triggeredBy: String,
        duration: Number,
        notes: String
    }
}, {
    timestamps: true
});

executionSchema.pre('save', async function(next) {
    if (this.isNew) {
        const lastExecution = await this.constructor.findOne({}, {}, { sort: { 'executionId': -1 } });
        this.executionId = lastExecution ? lastExecution.executionId + 1 : 1;
    }
    next();
});

executionSchema.methods.updateStatus = function() {
    if (this.recordsWithDiff > 0 && this.recordsReviewed >= this.recordsWithDiff) {
        this.status = 'completed';
    } else if (this.recordsWithDiff === 0) {
        this.status = 'completed';
    } else {
        this.status = 'pending';
    }
};

module.exports = mongoose.model('Execution', executionSchema);
