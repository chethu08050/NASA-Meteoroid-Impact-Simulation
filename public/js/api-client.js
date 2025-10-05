/**
 * NASA-Sim API Client
 * Handles communication with the enhanced backend API
 */

class NasaSimAPI {
    constructor(baseUrl = 'http://127.0.0.1:4001') {
        this.baseUrl = baseUrl;
        this.cache = new Map();
        this.cacheTimeout = 5 * 60 * 1000; // 5 minutes
    }

    /**
     * Generic API request method
     */
    async request(endpoint, options = {}) {
        const url = `${this.baseUrl}${endpoint}`;
        
        try {
            const response = await fetch(url, {
                headers: {
                    'Content-Type': 'application/json',
                    ...options.headers
                },
                ...options
            });

            if (!response.ok) {
                throw new Error(`API request failed: ${response.status} ${response.statusText}`);
            }

            return await response.json();
        } catch (error) {
            console.error(`API request failed for ${endpoint}:`, error);
            throw error;
        }
    }

    /**
     * Get cached data or fetch fresh data
     */
    async getCachedData(key, fetchFunction) {
        const cached = this.cache.get(key);
        const now = Date.now();

        if (cached && (now - cached.timestamp) < this.cacheTimeout) {
            return cached.data;
        }

        const data = await fetchFunction();
        this.cache.set(key, {
            data,
            timestamp: now
        });

        return data;
    }

    /**
     * Health check
     */
    async getHealth() {
        return await this.request('/health');
    }

    /**
     * Get all events
     */
    async getEvents() {
        return await this.request('/events');
    }

    /**
     * Create a new event
     */
    async createEvent(eventData) {
        return await this.request('/events', {
            method: 'POST',
            body: JSON.stringify(eventData)
        });
    }

    /**
     * Clear all events
     */
    async clearEvents() {
        return await this.request('/events', {
            method: 'DELETE'
        });
    }

    /**
     * Get NASA NEO data with risk assessments
     */
    async getNasaNeoData() {
        return await this.getCachedData('nasa-neo', async () => {
            return await this.request('/api/nasa/neo');
        });
    }

    /**
     * Get high-risk asteroids only
     */
    async getHighRiskAsteroids() {
        return await this.getCachedData('high-risk-asteroids', async () => {
            return await this.request('/api/nasa/neo/high-risk');
        });
    }

    /**
     * Get dashboard statistics
     */
    async getDashboardStats() {
        return await this.getCachedData('dashboard-stats', async () => {
            return await this.request('/api/dashboard/stats');
        });
    }

    /**
     * Simulate an asteroid impact
     */
    async simulateImpact(lat, lng, size = 50, velocity = 15) {
        return await this.request('/api/simulate/impact', {
            method: 'POST',
            body: JSON.stringify({ lat, lng, size, velocity })
        });
    }

    /**
     * Convert lat/lng to 3D coordinates on Earth sphere
     */
    latLngToVector3(lat, lng, radius = 1) {
        const phi = (90 - lat) * (Math.PI / 180);
        const theta = (lng + 180) * (Math.PI / 180);

        return {
            x: -(radius * Math.sin(phi) * Math.cos(theta)),
            y: radius * Math.cos(phi),
            z: radius * Math.sin(phi) * Math.sin(theta)
        };
    }

    /**
     * Convert 3D coordinates to lat/lng
     */
    vector3ToLatLng(x, y, z) {
        const radius = Math.sqrt(x * x + y * y + z * z);
        const lat = Math.acos(y / radius) * (180 / Math.PI) - 90;
        const lng = Math.atan2(z, -x) * (180 / Math.PI);

        return { lat, lng };
    }

    /**
     * Get risk level color
     */
    getRiskColor(riskLevel) {
        switch (riskLevel) {
            case 'HIGH': return '#ff4444';
            case 'MEDIUM': return '#ff8800';
            case 'LOW': return '#4caf50';
            default: return '#888888';
        }
    }

    /**
     * Format kinetic energy for display
     */
    formatKineticEnergy(energy) {
        if (energy >= 1000000) {
            return `${(energy / 1000000).toFixed(1)} Mt`;
        } else if (energy >= 1000) {
            return `${(energy / 1000).toFixed(1)} kt`;
        } else {
            return `${energy.toFixed(1)} t`;
        }
    }

    /**
     * Format distance for display
     */
    formatDistance(distance) {
        if (distance >= 1000000) {
            return `${(distance / 1000000).toFixed(1)}M km`;
        } else if (distance >= 1000) {
            return `${(distance / 1000).toFixed(1)}k km`;
        } else {
            return `${distance.toFixed(1)} km`;
        }
    }

    /**
     * Get asteroid size category
     */
    getAsteroidSizeCategory(diameter) {
        if (diameter >= 1000) return 'Large';
        if (diameter >= 500) return 'Medium';
        if (diameter >= 100) return 'Small';
        return 'Tiny';
    }

    /**
     * Calculate impact probability based on miss distance
     */
    calculateImpactProbability(missDistance, diameter) {
        if (missDistance <= diameter) return 1.0;
        if (missDistance <= diameter * 10) return 0.8;
        if (missDistance <= diameter * 100) return 0.3;
        if (missDistance <= diameter * 1000) return 0.1;
        return 0.01;
    }

    /**
     * Clear all cached data
     */
    clearCache() {
        this.cache.clear();
    }

    /**
     * Get cache status
     */
    getCacheStatus() {
        const status = {};
        for (const [key, value] of this.cache.entries()) {
            status[key] = {
                age: Date.now() - value.timestamp,
                maxAge: this.cacheTimeout,
                expired: (Date.now() - value.timestamp) > this.cacheTimeout
            };
        }
        return status;
    }
}

// Create global API instance
window.nasaSimAPI = new NasaSimAPI();

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = NasaSimAPI;
}
