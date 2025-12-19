// Configuración de la API según el entorno
const API_CONFIG = {
    development: {
        baseURL: 'http://localhost:3000/api',
        timeout: 30000
    },
    production: {
        baseURL: '/api',  // Mismo dominio en producción
        timeout: 30000
    }
};

// Detectar entorno automáticamente
const ENV = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'development'
    : 'production';

// Exportar configuración activa
const API = {
    baseURL: API_CONFIG[ENV].baseURL,
    timeout: API_CONFIG[ENV].timeout,
    
    // Helper para construir URLs completas
    url: (endpoint) => `${API.baseURL}${endpoint}`,
    
    // Wrapper para fetch con manejo de errores
    async fetch(endpoint, options = {}) {
        const url = this.url(endpoint);
        const config = {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...options.headers
            }
        };
        
        try {
            const response = await fetch(url, config);
            
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
            
            return await response.json();
        } catch (error) {
            console.error(`API Error [${endpoint}]:`, error);
            throw error;
        }
    }
};
