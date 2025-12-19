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
    // Campos de revisión actuales
    reviewStatus: {
        type: String,
        enum: ['pending', 'reviewed', 'resolved', 'ignored'],
        default: 'pending'
    },
    reviewedBy: String,
    reviewedAt: Date,
    reviewNotes: String,
    
    // Historial completo de cambios
    reviewHistory: [{
        action: {
            type: String,
            enum: ['created', 'status_changed', 'notes_updated', 'edited'],
            required: true
        },
        previousStatus: String,
        newStatus: String,
        previousNotes: String,
        newNotes: String,
        changedBy: String,
        changedAt: {
            type: Date,
            default: Date.now
        },
        ipAddress: String,  // Guardado pero NO expuesto en API
        userAgent: String   // Para tracking adicional
    }],
    
    // Metadata
    editCount: {
        type: Number,
        default: 0
    },
    lastEditedAt: Date,
    lastEditedBy: String
}, {
    timestamps: true
});

// Índices compuestos
recordSchema.index({ executionId: 1, reviewStatus: 1 });
recordSchema.index({ grupo: 1, executionId: 1 });

// Método para agregar entrada al historial
recordSchema.methods.addHistoryEntry = function(action, data, userInfo) {
    const entry = {
        action,
        previousStatus: this.reviewStatus,
        newStatus: data.status || this.reviewStatus,
        previousNotes: this.reviewNotes || '',
        newNotes: data.note || this.reviewNotes || '',
        changedBy: userInfo.user,
        changedAt: new Date(),
        ipAddress: userInfo.ip,
        userAgent: userInfo.userAgent
    };
    
    this.reviewHistory.push(entry);
    this.editCount += 1;
    this.lastEditedAt = new Date();
    this.lastEditedBy = userInfo.user;
};

// Método para obtener historial público (sin IP)
recordSchema.methods.getPublicHistory = function() {
    return this.reviewHistory.map(entry => ({
        action: entry.action,
        previousStatus: entry.previousStatus,
        newStatus: entry.newStatus,
        previousNotes: entry.previousNotes,
        newNotes: entry.newNotes,
        changedBy: entry.changedBy,
        changedAt: entry.changedAt
        // ipAddress y userAgent NO se incluyen
    }));
};

module.exports = mongoose.model('Record', recordSchema);
