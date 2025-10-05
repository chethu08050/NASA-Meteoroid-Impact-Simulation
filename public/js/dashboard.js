/**
 * NASA-Sim Enhanced Dashboard
 * Real-time asteroid monitoring and statistics
 */

class NasaSimDashboard {
    constructor(apiClient) {
        this.api = apiClient;
        this.updateInterval = null;
        this.isUpdating = false;
        this.lastUpdate = null;
        
        // Dashboard elements
        this.elements = {
            statsContainer: null,
            nasaDataContainer: null,
            highRiskContainer: null,
            lastUpdateElement: null
        };

        this.init();
    }

    init() {
        this.createDashboardElements();
        this.startAutoUpdate();
        this.bindEvents();
    }

    createDashboardElements() {
        // Create enhanced dashboard container
        const dashboardHTML = `
            <div class="panel enhanced-dashboard">
                <div class="panel-header">
                    <i class="fas fa-satellite-dish"></i>
                    <h3>NASA Control Center</h3>
                    <div class="dashboard-controls">
                        <button id="refreshNasaData" class="btn btn-primary" style="padding: 5px 10px; font-size: 0.8rem;">
                            <i class="fas fa-sync-alt"></i> Refresh NASA Data
                        </button>
                        <button id="clearCache" class="btn btn-warning" style="padding: 5px 10px; font-size: 0.8rem;">
                            <i class="fas fa-trash"></i> Clear Cache
                        </button>
                    </div>
                </div>
                <div class="panel-content">
                    <!-- Real-time Statistics -->
                    <div class="dashboard-stats" id="dashboardStats">
                        <div class="dashboard-stat">
                            <div class="stat-icon">🌍</div>
                            <div class="stat-info">
                                <div class="stat-number" id="totalAsteroidsToday">-</div>
                                <div class="stat-label">Asteroids Today</div>
                            </div>
                        </div>
                        <div class="dashboard-stat">
                            <div class="stat-icon">⚠️</div>
                            <div class="stat-info">
                                <div class="stat-number" id="hazardousAsteroids">-</div>
                                <div class="stat-label">Potentially Hazardous</div>
                            </div>
                        </div>
                        <div class="dashboard-stat">
                            <div class="stat-icon">🚨</div>
                            <div class="stat-info">
                                <div class="stat-number" id="highRiskAsteroids">-</div>
                                <div class="stat-label">High Risk</div>
                            </div>
                        </div>
                        <div class="dashboard-stat">
                            <div class="stat-icon">💥</div>
                            <div class="stat-info">
                                <div class="stat-number" id="totalEvents">-</div>
                                <div class="stat-label">Total Events</div>
                            </div>
                        </div>
                    </div>

                    <!-- NASA Data Status -->
                    <div class="nasa-data-status" id="nasaDataStatus">
                        <div class="status-indicator">
                            <div class="status-dot" id="nasaStatusDot"></div>
                            <span id="nasaStatusText">Connecting to NASA...</span>
                        </div>
                        <div class="last-update" id="lastUpdate">
                            <i class="fas fa-clock"></i> Last update: <span id="lastUpdateTime">-</span>
                        </div>
                    </div>

                    <!-- High Risk Asteroids List -->
                    <div class="high-risk-asteroids" id="highRiskAsteroidsList">
                        <h4><i class="fas fa-exclamation-triangle"></i> High Risk Asteroids</h4>
                        <div class="asteroids-list" id="asteroidsList">
                            <div class="loading-message">
                                <i class="fas fa-spinner fa-spin"></i> Loading NASA data...
                            </div>
                        </div>
                    </div>

                    <!-- Recent Events Timeline -->
                    <div class="recent-events" id="recentEvents">
                        <h4><i class="fas fa-history"></i> Recent Events</h4>
                        <div class="events-timeline" id="eventsTimeline">
                            <div class="loading-message">
                                <i class="fas fa-spinner fa-spin"></i> Loading events...
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;

        // Insert dashboard into sidebar
        const sidebar = document.querySelector('.sidebar');
        if (sidebar) {
            const existingDashboard = sidebar.querySelector('.enhanced-dashboard');
            if (existingDashboard) {
                existingDashboard.remove();
            }
            sidebar.insertAdjacentHTML('beforeend', dashboardHTML);
        }

        this.cacheElements();
    }

    cacheElements() {
        this.elements.statsContainer = document.getElementById('dashboardStats');
        this.elements.nasaDataContainer = document.getElementById('nasaDataStatus');
        this.elements.highRiskContainer = document.getElementById('asteroidsList');
        this.elements.lastUpdateElement = document.getElementById('lastUpdateTime');
        this.elements.nasaStatusDot = document.getElementById('nasaStatusDot');
        this.elements.nasaStatusText = document.getElementById('nasaStatusText');
        this.elements.eventsTimeline = document.getElementById('eventsTimeline');
    }

    bindEvents() {
        // Refresh NASA data button
        const refreshBtn = document.getElementById('refreshNasaData');
        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => this.refreshNasaData());
        }

        // Clear cache button
        const clearCacheBtn = document.getElementById('clearCache');
        if (clearCacheBtn) {
            clearCacheBtn.addEventListener('click', () => this.clearCache());
        }
    }

    async startAutoUpdate() {
        // Initial update
        await this.updateDashboard();

        // Set up auto-refresh every 30 seconds
        this.updateInterval = setInterval(() => {
            this.updateDashboard();
        }, 30000);
    }

    async updateDashboard() {
        if (this.isUpdating) return;
        
        this.isUpdating = true;
        
        try {
            // Update statistics
            await this.updateStatistics();
            
            // Update NASA data
            await this.updateNasaData();
            
            // Update high-risk asteroids
            await this.updateHighRiskAsteroids();
            
            // Update recent events
            await this.updateRecentEvents();
            
            this.lastUpdate = new Date();
            this.updateLastUpdateTime();
            
        } catch (error) {
            console.error('Dashboard update failed:', error);
            this.showError('Failed to update dashboard data');
        } finally {
            this.isUpdating = false;
        }
    }

    async updateStatistics() {
        try {
            const stats = await this.api.getDashboardStats();
            
            // Update stat numbers
            this.updateStatNumber('totalAsteroidsToday', stats.totalAsteroidsToday);
            this.updateStatNumber('hazardousAsteroids', stats.hazardousAsteroids);
            this.updateStatNumber('highRiskAsteroids', stats.highRiskAsteroids);
            this.updateStatNumber('totalEvents', stats.totalEvents);
            
        } catch (error) {
            console.error('Failed to update statistics:', error);
        }
    }

    async updateNasaData() {
        try {
            const nasaData = await this.api.getNasaNeoData();
            
            // Update NASA connection status
            this.elements.nasaStatusDot.style.background = '#4caf50';
            this.elements.nasaStatusText.textContent = `Connected to NASA (${nasaData.elementCount} objects)`;
            
        } catch (error) {
            console.error('Failed to update NASA data:', error);
            this.elements.nasaStatusDot.style.background = '#ff4444';
            this.elements.nasaStatusText.textContent = 'NASA API unavailable';
        }
    }

    async updateHighRiskAsteroids() {
        try {
            const highRiskData = await this.api.getHighRiskAsteroids();
            
            if (highRiskData.asteroids.length === 0) {
                this.elements.highRiskContainer.innerHTML = `
                    <div class="no-risk-message">
                        <i class="fas fa-check-circle"></i> No high-risk asteroids detected
                    </div>
                `;
                return;
            }

            const asteroidsHTML = highRiskData.asteroids.map(asteroid => `
                <div class="asteroid-item high-risk">
                    <div class="asteroid-header">
                        <div class="asteroid-name">${asteroid.name}</div>
                        <div class="risk-badge high">${asteroid.riskAssessment.riskLevel}</div>
                    </div>
                    <div class="asteroid-details">
                        <div class="detail-row">
                            <span class="detail-label">Size:</span>
                            <span class="detail-value">${asteroid.diameter.toFixed(1)}m</span>
                        </div>
                        <div class="detail-row">
                            <span class="detail-label">Velocity:</span>
                            <span class="detail-value">${asteroid.velocity.toFixed(1)} km/s</span>
                        </div>
                        <div class="detail-row">
                            <span class="detail-label">Miss Distance:</span>
                            <span class="detail-value">${this.api.formatDistance(asteroid.missDistance)}</span>
                        </div>
                        <div class="detail-row">
                            <span class="detail-label">Energy:</span>
                            <span class="detail-value">${this.api.formatKineticEnergy(asteroid.riskAssessment.kineticEnergy)}</span>
                        </div>
                        <div class="detail-row">
                            <span class="detail-label">Approach:</span>
                            <span class="detail-value">${asteroid.approachDate || 'Unknown'}</span>
                        </div>
                    </div>
                </div>
            `).join('');

            this.elements.highRiskContainer.innerHTML = asteroidsHTML;
            
        } catch (error) {
            console.error('Failed to update high-risk asteroids:', error);
            this.elements.highRiskContainer.innerHTML = `
                <div class="error-message">
                    <i class="fas fa-exclamation-triangle"></i> Failed to load high-risk asteroids
                </div>
            `;
        }
    }

    async updateRecentEvents() {
        try {
            const eventsData = await this.api.getEvents();
            const recentEvents = eventsData.events.slice(-5).reverse(); // Last 5 events, newest first
            
            if (recentEvents.length === 0) {
                this.elements.eventsTimeline.innerHTML = `
                    <div class="no-events-message">
                        <i class="fas fa-info-circle"></i> No events recorded yet
                    </div>
                `;
                return;
            }

            const eventsHTML = recentEvents.map(event => {
                const timestamp = new Date(event.timestamp).toLocaleTimeString();
                const riskColor = this.api.getRiskColor(event.riskLevel || 'UNKNOWN');
                
                return `
                    <div class="timeline-event ${event.type}">
                        <div class="event-header">
                            <div class="event-type">${event.type.toUpperCase()}</div>
                            <div class="event-time">${timestamp}</div>
                        </div>
                        <div class="event-details">
                            <div class="event-location">
                                <i class="fas fa-map-marker-alt"></i> 
                                ${event.lat.toFixed(2)}°N, ${event.lng.toFixed(2)}°E
                            </div>
                            ${event.riskLevel ? `
                                <div class="event-risk" style="color: ${riskColor};">
                                    <i class="fas fa-shield-alt"></i> Risk: ${event.riskLevel}
                                </div>
                            ` : ''}
                        </div>
                    </div>
                `;
            }).join('');

            this.elements.eventsTimeline.innerHTML = eventsHTML;
            
        } catch (error) {
            console.error('Failed to update recent events:', error);
            this.elements.eventsTimeline.innerHTML = `
                <div class="error-message">
                    <i class="fas fa-exclamation-triangle"></i> Failed to load events
                </div>
            `;
        }
    }

    updateStatNumber(elementId, value) {
        const element = document.getElementById(elementId);
        if (element) {
            // Animate number change
            const currentValue = parseInt(element.textContent) || 0;
            if (currentValue !== value) {
                this.animateNumber(element, currentValue, value);
            }
        }
    }

    animateNumber(element, start, end) {
        const duration = 500;
        const startTime = performance.now();
        
        const animate = (currentTime) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            
            const current = Math.round(start + (end - start) * progress);
            element.textContent = current;
            
            if (progress < 1) {
                requestAnimationFrame(animate);
            }
        };
        
        requestAnimationFrame(animate);
    }

    updateLastUpdateTime() {
        if (this.elements.lastUpdateElement && this.lastUpdate) {
            this.elements.lastUpdateElement.textContent = this.lastUpdate.toLocaleTimeString();
        }
    }

    async refreshNasaData() {
        this.api.clearCache();
        await this.updateDashboard();
    }

    clearCache() {
        this.api.clearCache();
        this.showMessage('Cache cleared successfully');
    }

    showError(message) {
        this.showMessage(message, 'error');
    }

    showMessage(message, type = 'info') {
        // Create temporary message element
        const messageEl = document.createElement('div');
        messageEl.className = `dashboard-message ${type}`;
        messageEl.innerHTML = `
            <i class="fas fa-${type === 'error' ? 'exclamation-triangle' : 'info-circle'}"></i>
            ${message}
        `;
        
        // Insert at top of dashboard
        const dashboard = document.querySelector('.enhanced-dashboard .panel-content');
        if (dashboard) {
            dashboard.insertBefore(messageEl, dashboard.firstChild);
            
            // Remove after 3 seconds
            setTimeout(() => {
                if (messageEl.parentNode) {
                    messageEl.parentNode.removeChild(messageEl);
                }
            }, 3000);
        }
    }

    destroy() {
        if (this.updateInterval) {
            clearInterval(this.updateInterval);
        }
    }
}

// Initialize dashboard when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    if (window.nasaSimAPI) {
        window.nasaSimDashboard = new NasaSimDashboard(window.nasaSimAPI);
    }
});

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = NasaSimDashboard;
}
