const mongoose = require('mongoose');

const recordSchema = new mongoose.Schema({
    executionId: {
        type: Number,
        required: true,
        index: true
    },
    grupo: {
        type: String,
        required: true
    },
    website: {
        type: String,
        required: true
    },
    username: {
        type: String,
        required: true
    },
    fechaAnterior: String,
    fechaActual: String,
    balanceAnterior: Number,
    balanceActual: Number,
    totalSumAdd: {
        type: Number,
        default: 0
    },
    totalSumWithdraw: {
        type: Number,
        default: 0
    },
    variacionEsperada: {
        type: Number,
        default: 0
    },
    variacionReal: {
        type: Number,
        default: 0
    },
    diferenciaVariacion: {
        type: Number,
        required: true
    },
    reviewStatus: {
        type: String,
        enum: ['pending', 'reviewed', 'resolved', 'ignored'],
        default: 'pending'
    },
    reviewedBy: String,
    reviewedAt: Date,
    reviewNotes: String,
    reviewHistory: [{
        status: String,
        by: String,
        at: Date,
        note: String
    }]
}, {
    timestamps: true
});

recordSchema.index({ executionId: 1, reviewStatus: 1 });
recordSchema.index({ grupo: 1, executionId: 1 });

module.exports = mongoose.model('Record', recordSchema);
