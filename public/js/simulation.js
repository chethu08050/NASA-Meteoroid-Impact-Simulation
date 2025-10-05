// 3D Earth-Sun-Moon Simulation
class SolarSystemSimulation {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.sun = null;
        this.earth = null;
        this.moon = null;
        this.earthOrbit = null;
        this.moonOrbit = null;
        
        this.earthAngle = 0;
        this.moonAngle = 0;
        this.earthDistance = 150;
        this.moonDistance = 30;
        
        // Meteoroid system
        this.meteoroids = [];
        this.meteoroidTrails = [];
        
        // Warning system
        this.earthImpactCount = 0;
        this.missilesLaunched = 0;
        this.missilesIntercepted = 0;
        this.totalMeteoroidsCreated = 0;
        this.warningActive = false;
        this.warningTimeout = null;
        
        // Proximity warning system
        this.proximityWarningActive = false;
        this.proximityTimeout = null;
        this.earthSafeZoneRadius = 150; // Warning zone around Earth (increased to 3x)
        this.earthDangerZoneRadius = 70; // Danger zone around Earth (intercept threshold)
        this.currentThreatLevel = 'SAFE';
        this.meteoroidsInRange = [];

        // Missile interception system
        this.missiles = []; // active missiles
        this.missileSpeed = 18; // units per frame
        this.missileSize = 1.2;
        this.missileLife = 300; // frames
        
        // Map system
        this.map = null;
        this.mapMarkers = [];
        this.impactLocations = [];
        this.mapVisible = false;

        // Backend API
        this.apiBaseUrl = 'http://127.0.0.1:4001';
        
        // NASA API Integration
        this.nasaApiKey = '75zugOofu1mZobgMJysNlNClTPfTOettbfIVIcst';
        this.nasaApiBaseUrl = 'https://api.nasa.gov/neo/rest/v1';
        this.realAsteroids = [];
        this.lastNasaFetch = 0;
        this.nasaFetchInterval = 300000; // 5 minutes
        
        // Danger zone sound system
        this.dangerSoundActive = false;
        this.dangerSoundInterval = null;
        this.dangerBeepCount = 0;
        
        // Initialize warning system
        this.initializeWarningSystem();
        
        this.isPlaying = true;
        this.speed = 1;
        this.showOrbits = true;
        
        this.init();
        this.initializeMap();
        this.setupControls();
        this.animate();
    }
    
    init() {
        // Scene setup
        this.scene = new THREE.Scene();
        this.scene.position.set(0, 0, 0); // Ensure scene is centered
        
        // Camera setup
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.camera.position.set(0, 0, 300); // Centered position
        this.camera.lookAt(0, 0, 0); // Look at the center of the scene
        
        // Renderer setup
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.setPixelRatio(window.devicePixelRatio); // Improve rendering quality
        
        // Append to the new container
        const container = document.getElementById('simulation-container');
        if (container) {
            // Ensure the container has the correct size
            container.style.width = '100%';
            container.style.height = '100%';
            container.style.position = 'relative';
            container.appendChild(this.renderer.domElement);
        } else {
            document.body.appendChild(this.renderer.domElement);
        }
        
        // Add stars background
        this.createStars();
        
        // Create celestial bodies
        this.createSun();
        this.createEarth();
        this.createMoon();
        this.createOrbits();
        
        // Add lighting
        this.setupLighting();
        
        // Add controls
        this.setupOrbitControls();
        
        // Add click-to-simulate functionality
        this.setupClickToSimulate();
        
        // Handle window resize
        window.addEventListener('resize', () => this.onWindowResize(), false);
    }
    
    initializeMap() {
        // Initialize the Leaflet map when needed
        this.setupMapControls();
    }
    
    setupMapControls() {
        const toggleMapBtn = document.getElementById('toggleMap');
        const closeMapBtn = document.getElementById('closeMap');
        const worldMap = document.getElementById('worldMap');
        
        if (toggleMapBtn) {
            toggleMapBtn.addEventListener('click', () => {
                this.showMap();
            });
        }
        
        if (closeMapBtn) {
            closeMapBtn.addEventListener('click', () => {
                this.hideMap();
            });
        }
        
        // Close map when clicking outside
        if (worldMap) {
            worldMap.addEventListener('click', (e) => {
                if (e.target === worldMap) {
                    this.hideMap();
                }
            });
        }
    }
    
    showMap() {
        const worldMap = document.getElementById('worldMap');
        if (!worldMap) return;
        
        this.mapVisible = true;
        worldMap.style.display = 'flex';
        
        // Initialize map if not already done
        if (!this.map) {
            this.initializeLeafletMap();
        }
        
        // Update map button text
        const toggleMapBtn = document.getElementById('toggleMap');
        if (toggleMapBtn) {
            toggleMapBtn.textContent = '🌍 Hide Impact Map';
        }
    }
    
    hideMap() {
        const worldMap = document.getElementById('worldMap');
        if (!worldMap) return;
        
        this.mapVisible = false;
        worldMap.style.display = 'none';
        
        // Update map button text
        const toggleMapBtn = document.getElementById('toggleMap');
        if (toggleMapBtn) {
            toggleMapBtn.textContent = '🌍 View Impact Map';
        }
    }
    
    initializeLeafletMap() {
        const mapContainer = document.getElementById('mapContainer');
        if (!mapContainer || !window.L) return;
        
        // Create map centered on Earth
        this.map = L.map('mapContainer').setView([0, 0], 2);
        
        // Add tile layer (using OpenStreetMap)
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors',
            maxZoom: 10
        }).addTo(this.map);
        
        // Add existing impact markers already in memory
        this.impactLocations.forEach(impact => {
            this.addImpactMarker(impact.lat, impact.lng, impact.type, impact.timestamp);
        });

        // Load events from backend and render
        this.fetchAndRenderEventsFromBackend();
    }
    
    // Convert 3D simulation coordinates to lat/lng
    convertToLatLng(position) {
        // Convert 3D position to spherical coordinates
        const x = position.x;
        const y = position.y;
        const z = position.z;
        
        // Calculate latitude and longitude
        const lat = Math.asin(y / Math.sqrt(x*x + y*y + z*z)) * (180 / Math.PI);
        const lng = Math.atan2(z, x) * (180 / Math.PI);
        
        return { lat: lat, lng: lng };
    }
    
    addImpactMarker(lat, lng, type = 'impact', timestamp = null) {
        // Store impact location regardless of map state
        this.impactLocations.push({
            lat: lat,
            lng: lng,
            type: type,
            timestamp: timestamp || Date.now()
        });
        
        // Attempt to persist to backend (fire-and-forget)
        this.postEventToBackend(type, lat, lng, timestamp).catch(() => {});

        // Only add marker to map if map is initialized
        if (!this.map) return;
        
        let color = '#ff6600';
        if (type === 'impact') color = '#ff0000';
        else if (type === 'nearmiss') color = '#ff6600';
        else if (type === 'predicted') color = '#00aaff';
        const icon = L.divIcon({
            className: 'impact-marker',
            html: `<div style="
                width: 15px;
                height: 15px;
                background: ${color};
                border: 2px solid white;
                border-radius: 50%;
                box-shadow: 0 0 10px ${color};
            "></div>`,
            iconSize: [15, 15],
            iconAnchor: [7, 7]
        });
        
        const marker = L.marker([lat, lng], { icon: icon }).addTo(this.map);
        
        // Add popup with impact information
        const timeStr = timestamp ? new Date(timestamp).toLocaleString() : 'Unknown time';
        const typeStr = type === 'impact' ? 'Impact' : (type === 'predicted' ? 'Predicted Impact' : 'Near Miss');
        marker.bindPopup(`
            <div style="text-align: center;">
                <h4>${typeStr} Event</h4>
                <p><strong>Time:</strong> ${timeStr}</p>
                <p><strong>Location:</strong> ${lat.toFixed(2)}°N, ${lng.toFixed(2)}°E</p>
            </div>
        `);
        
        this.mapMarkers.push(marker);
        
        return marker;
    }

    maybeMarkPredictedImpactForMeteoroid(meteoroid) {
        try {
            if (!this.predictModuleLoaded || !this.predictCollisionLinear) return;
            const p0 = meteoroid.position.clone();
            const v = meteoroid.velocity ? meteoroid.velocity.clone() : new THREE.Vector3(0,0,0);
            const earthPos = this.earth.position.clone();
            const earthRadius = 8;
            const meteoroidRadius = meteoroid.size || 0;
            const result = this.predictCollisionLinear(p0, v, earthPos, earthRadius, meteoroidRadius, 600);
            if (result && result.willCollide && result.collisionPoint) {
                const coords = this.convertToLatLng(result.collisionPoint);
                // Avoid duplicate predicted markers for the same meteoroid
                if (!meteoroid._predictedMarked) {
                    this.addImpactMarker(coords.lat, coords.lng, 'predicted', Date.now());
                    this.addToAlertLog(`Predicted impact at ${coords.lat.toFixed(1)}°N, ${coords.lng.toFixed(1)}°E`, 'INFO');
                    meteoroid._predictedMarked = true;
                    
                    // Add to dashboard
                    this.addEventToDashboard('predicted', coords.lat, coords.lng, `Predicted impact - Size: ${meteoroid.size.toFixed(1)}`);
                }
            }
        } catch (e) {
            // ignore prediction errors
        }
    }

    async postEventToBackend(type, lat, lng, timestamp) {
        try {
            const body = { type, lat, lng, timestamp: timestamp || Date.now() };
            await fetch(`${this.apiBaseUrl}/events`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
        } catch (e) {
            // Silently ignore network errors to avoid disrupting the simulation
        }
    }

    async fetchAndRenderEventsFromBackend() {
        try {
            const res = await fetch(`${this.apiBaseUrl}/events`, { method: 'GET' });
            if (!res.ok) return;
            const data = await res.json();
            if (!data || !Array.isArray(data.events)) return;

            // Add markers for any events not already present in memory
            const key = (e) => `${e.type}:${e.lat.toFixed(5)}:${e.lng.toFixed(5)}:${Math.floor((e.timestamp||0)/1000)}`;
            const existing = new Set(this.impactLocations.map(i => key(i)));
            data.events.forEach(evt => {
                const evtKey = key(evt);
                if (!existing.has(evtKey)) {
                    this.addImpactMarker(evt.lat, evt.lng, evt.type, evt.timestamp);
                    existing.add(evtKey);
                }
            });
        } catch (e) {
            // Ignore fetch errors
        }
    }
    
    createStars() {
        const starsGeometry = new THREE.BufferGeometry();
        const starsMaterial = new THREE.PointsMaterial({ color: 0xFFFFFF, size: 0.5 });
        
        const starsVertices = [];
        for (let i = 0; i < 10000; i++) {
            const x = (Math.random() - 0.5) * 2000;
            const y = (Math.random() - 0.5) * 2000;
            const z = (Math.random() - 0.5) * 2000;
            starsVertices.push(x, y, z);
        }
        
        starsGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starsVertices, 3));
        const stars = new THREE.Points(starsGeometry, starsMaterial);
        this.scene.add(stars);
    }
    
    createSun() {
        const sunGeometry = new THREE.SphereGeometry(20, 32, 32);
        const sunMaterial = new THREE.MeshBasicMaterial({ 
            color: 0xFFFF00,
            emissive: 0xFF6600,
            emissiveIntensity: 0.3
        });
        
        this.sun = new THREE.Mesh(sunGeometry, sunMaterial);
        this.sun.position.set(0, 0, 0);
        this.scene.add(this.sun);
        
        // Add sun glow effect
        const glowGeometry = new THREE.SphereGeometry(25, 32, 32);
        const glowMaterial = new THREE.MeshBasicMaterial({
            color: 0xFFFF00,
            transparent: true,
            opacity: 0.1
        });
        const glow = new THREE.Mesh(glowGeometry, glowMaterial);
        this.sun.add(glow);
    }
    
    createEarth() {
        const earthGeometry = new THREE.SphereGeometry(8, 64, 64);
        
        // Create realistic Earth material with multiple textures
        const earthMaterial = new THREE.MeshPhongMaterial({
            color: 0x2233FF,
            shininess: 100,
            transparent: true,
            opacity: 0.9
        });
        
        this.earth = new THREE.Mesh(earthGeometry, earthMaterial);
        this.earth.position.set(this.earthDistance, 0, 0);
        this.earth.castShadow = true;
        this.earth.receiveShadow = true;
        this.scene.add(this.earth);
        
        // Add detailed continents with realistic colors
        const continentGeometry = new THREE.SphereGeometry(8.05, 64, 64);
        const continentMaterial = new THREE.MeshPhongMaterial({
            color: 0x228B22,
            transparent: true,
            opacity: 0.7,
            shininess: 30
        });
        const continents = new THREE.Mesh(continentGeometry, continentMaterial);
        this.earth.add(continents);
        
        // Add cloud layer
        const cloudGeometry = new THREE.SphereGeometry(8.1, 32, 32);
        const cloudMaterial = new THREE.MeshPhongMaterial({
            color: 0xFFFFFF,
            transparent: true,
            opacity: 0.3,
            shininess: 10
        });
        const clouds = new THREE.Mesh(cloudGeometry, cloudMaterial);
        this.earth.add(clouds);
        
        // Add enhanced atmosphere with glow effect
        const atmosphereGeometry = new THREE.SphereGeometry(10, 32, 32);
        const atmosphereMaterial = new THREE.MeshBasicMaterial({
            color: 0x87CEEB,
            transparent: true,
            opacity: 0.15,
            side: THREE.BackSide
        });
        const atmosphere = new THREE.Mesh(atmosphereGeometry, atmosphereMaterial);
        this.earth.add(atmosphere);
        
        // Add outer glow ring for atmosphere
        const glowGeometry = new THREE.SphereGeometry(10.5, 32, 32);
        const glowMaterial = new THREE.MeshBasicMaterial({
            color: 0x4169E1,
            transparent: true,
            opacity: 0.05,
            side: THREE.BackSide
        });
        const glow = new THREE.Mesh(glowGeometry, glowMaterial);
        this.earth.add(glow);
        
        // Store references for impact effects
        this.earthClouds = clouds;
        this.earthAtmosphere = atmosphere;
        this.earthGlow = glow;
        
        // Initialize impact effects array
        this.earthImpactEffects = [];
        
        // Initialize dashboard
        this.initializeDashboard();
        
        // Initialize AI risk assessment
        this.initializeAIRiskAssessment();
    }
    
    initializeDashboard() {
        // Dashboard event tracking
        this.eventStats = {
            total: 0,
            impacts: 0,
            nearMisses: 0,
            predictions: 0
        };
        
        this.recentEvents = [];
        this.maxRecentEvents = 10;
        
        // Setup refresh button
        const refreshBtn = document.getElementById('refreshEvents');
        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => {
                this.refreshDashboard();
            });
        }
        
        // Setup NASA refresh button
        const nasaRefreshBtn = document.getElementById('refreshNasa');
        if (nasaRefreshBtn) {
            nasaRefreshBtn.addEventListener('click', () => {
                this.refreshNasaData();
            });
        }
        
        // Initial dashboard update
        this.updateDashboard();
        
        // Initialize NASA API integration
        this.initializeNasaIntegration();
    }
    
    async initializeNasaIntegration() {
        try {
            await this.fetchNasaAsteroids();
            this.addToAlertLog('NASA asteroid data loaded successfully', 'INFO');
        } catch (error) {
            console.error('Failed to load NASA asteroid data:', error);
            this.addToAlertLog('Failed to load NASA asteroid data', 'WARNING');
        }
    }
    
    async fetchNasaAsteroids() {
        const now = Date.now();
        if (now - this.lastNasaFetch < this.nasaFetchInterval) {
            return; // Don't fetch too frequently
        }
        
        try {
            const today = new Date().toISOString().split('T')[0];
            const url = `${this.nasaApiBaseUrl}/feed?start_date=${today}&end_date=${today}&api_key=${this.nasaApiKey}`;
            
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`NASA API error: ${response.status}`);
            }
            
            const data = await response.json();
            this.processNasaData(data);
            this.lastNasaFetch = now;
            
        } catch (error) {
            console.error('NASA API fetch error:', error);
            throw error;
        }
    }
    
    processNasaData(data) {
        this.realAsteroids = [];
        
        if (data.near_earth_objects) {
            Object.keys(data.near_earth_objects).forEach(date => {
                const asteroids = data.near_earth_objects[date];
                asteroids.forEach(asteroid => {
                    this.realAsteroids.push({
                        id: asteroid.id,
                        name: asteroid.name,
                        diameter: asteroid.estimated_diameter?.meters?.estimated_diameter_max || 10,
                        velocity: asteroid.close_approach_data?.[0]?.relative_velocity?.kilometers_per_second || 10,
                        missDistance: asteroid.close_approach_data?.[0]?.miss_distance?.kilometers || 1000000,
                        isHazardous: asteroid.is_potentially_hazardous_asteroid,
                        approachDate: asteroid.close_approach_data?.[0]?.close_approach_date,
                        orbitClass: asteroid.orbital_data?.orbit_class?.orbit_class_type || 'Unknown'
                    });
                });
            });
        }
        
        // Add real asteroid info to dashboard
        this.addToAlertLog(`Loaded ${this.realAsteroids.length} real asteroids from NASA`, 'INFO');
        
        // Create some real asteroids in simulation
        this.spawnRealAsteroids();
    }
    
    spawnRealAsteroids() {
        // Spawn up to 3 real asteroids in the simulation
        const asteroidsToSpawn = Math.min(3, this.realAsteroids.length);
        
        for (let i = 0; i < asteroidsToSpawn; i++) {
            const asteroid = this.realAsteroids[i];
            this.createRealAsteroid(asteroid);
        }
    }
    
    createRealAsteroid(asteroidData) {
        // Convert real asteroid data to simulation parameters
        const size = Math.max(0.5, Math.min(5, asteroidData.diameter / 100)); // Scale diameter
        const speed = Math.max(0.5, Math.min(3, asteroidData.velocity / 10)); // Scale velocity
        
        // Position asteroid at edge of simulation
        const angle = Math.random() * Math.PI * 2;
        const distance = 200 + Math.random() * 100;
        const position = new THREE.Vector3(
            Math.cos(angle) * distance,
            (Math.random() - 0.5) * 50,
            Math.sin(angle) * distance
        );
        
        // Direction towards Earth
        const direction = new THREE.Vector3()
            .subVectors(this.earth.position, position)
            .normalize()
            .add(new THREE.Vector3(
                (Math.random() - 0.5) * 0.5,
                (Math.random() - 0.5) * 0.5,
                (Math.random() - 0.5) * 0.5
            ))
            .normalize();
        
        const meteoroid = this.createMeteoroid(position, direction, speed, size);
        
        // Mark as real asteroid
        meteoroid.isRealAsteroid = true;
        meteoroid.asteroidData = asteroidData;
        
        // Add special visual effect for real asteroids
        this.addRealAsteroidEffects(meteoroid);
        
        // Add to dashboard
        this.addEventToDashboard('predicted', 0, 0, `Real asteroid: ${asteroidData.name} (${asteroidData.orbitClass})`);
        
        return meteoroid;
    }
    
    addRealAsteroidEffects(meteoroid) {
        // Add special glow for real asteroids
        const glowGeometry = new THREE.SphereGeometry(meteoroid.size * 1.5, 16, 16);
        const glowMaterial = new THREE.MeshBasicMaterial({
            color: 0x00FF00,
            transparent: true,
            opacity: 0.3
        });
        const glow = new THREE.Mesh(glowGeometry, glowMaterial);
        meteoroid.add(glow);
        
        // Add pulsing effect
        const pulseGlow = () => {
            if (meteoroid.life > 0) {
                glow.material.opacity = 0.3 + 0.2 * Math.sin(Date.now() * 0.01);
                requestAnimationFrame(pulseGlow);
            }
        };
        pulseGlow();
    }
    
    async refreshNasaData() {
        try {
            await this.fetchNasaAsteroids();
            this.addToAlertLog('NASA asteroid data refreshed', 'INFO');
        } catch (error) {
            this.addToAlertLog('Failed to refresh NASA data', 'WARNING');
        }
    }
    
    updateDashboard() {
        // Update statistics
        document.getElementById('totalEvents').textContent = this.eventStats.total;
        document.getElementById('impactEvents').textContent = this.eventStats.impacts;
        document.getElementById('nearMissEvents').textContent = this.eventStats.nearMisses;
        document.getElementById('predictedEvents').textContent = this.eventStats.predictions;
        
        // Update timeline
        this.updateEventTimeline();
    }
    
    updateEventTimeline() {
        const timelineContent = document.getElementById('timelineContent');
        if (!timelineContent) return;
        
        if (this.recentEvents.length === 0) {
            timelineContent.innerHTML = `
                <div style="color: #888; text-align: center; padding: 20px;">
                    <i class="fas fa-clock"></i> No events recorded yet...
                </div>
            `;
            return;
        }
        
        timelineContent.innerHTML = '';
        
        // Show recent events (most recent first)
        this.recentEvents.slice().reverse().forEach(event => {
            const eventElement = this.createEventElement(event);
            timelineContent.appendChild(eventElement);
        });
    }
    
    createEventElement(event) {
        const eventDiv = document.createElement('div');
        eventDiv.className = `timeline-event ${event.type}`;
        
        const timeStr = new Date(event.timestamp).toLocaleTimeString();
        const typeStr = this.getEventTypeString(event.type);
        
        eventDiv.innerHTML = `
            <div class="event-header">
                <div class="event-type">${typeStr}</div>
                <div class="event-time">${timeStr}</div>
            </div>
            <div class="event-details">${event.description || 'Event detected'}</div>
            <div class="event-location">📍 ${event.lat.toFixed(2)}°N, ${event.lng.toFixed(2)}°E</div>
        `;
        
        return eventDiv;
    }
    
    getEventTypeString(type) {
        switch(type) {
            case 'impact': return '💥 Impact Event';
            case 'nearmiss': return '⚠️ Near Miss';
            case 'predicted': return '🔮 Predicted Impact';
            default: return '📡 Event';
        }
    }
    
    addEventToDashboard(type, lat, lng, description = null) {
        const event = {
            type: type,
            lat: lat,
            lng: lng,
            timestamp: Date.now(),
            description: description
        };
        
        // Update statistics
        this.eventStats.total++;
        switch(type) {
            case 'impact':
                this.eventStats.impacts++;
                break;
            case 'nearmiss':
                this.eventStats.nearMisses++;
                break;
            case 'predicted':
                this.eventStats.predictions++;
                break;
        }
        
        // Add to recent events
        this.recentEvents.push(event);
        if (this.recentEvents.length > this.maxRecentEvents) {
            this.recentEvents.shift(); // Remove oldest
        }
        
        // Update dashboard
        this.updateDashboard();
        
        // Update risk assessment display
        this.updateRiskAssessmentDisplay();
    }
    
    updateRiskAssessmentDisplay() {
        const summary = this.getGlobalRiskSummary();
        
        // Update summary stats
        document.getElementById('totalAssessments').textContent = summary.totalAssessments;
        document.getElementById('averageRisk').textContent = summary.averageRisk;
        document.getElementById('highestThreat').textContent = summary.highestThreat;
        document.getElementById('totalEnergy').textContent = summary.totalEnergy.toLocaleString();
        
        // Update average risk icon
        const averageRiskIcon = document.getElementById('averageRiskIcon');
        if (averageRiskIcon) {
            switch(summary.averageRisk) {
                case 'HIGH':
                    averageRiskIcon.textContent = '🚨';
                    break;
                case 'MEDIUM':
                    averageRiskIcon.textContent = '⚠️';
                    break;
                default:
                    averageRiskIcon.textContent = 'ℹ️';
            }
        }
        
        // Update latest assessment
        this.updateLatestRiskAssessment();
    }
    
    updateLatestRiskAssessment() {
        const latestAssessmentDiv = document.getElementById('latestRiskAssessment');
        if (!latestAssessmentDiv) return;
        
        if (this.riskHistory.length === 0) {
            latestAssessmentDiv.innerHTML = `
                <div style="color: #888; text-align: center; padding: 10px;">
                    <i class="fas fa-clock"></i> No assessments yet...
                </div>
            `;
            return;
        }
        
        const latest = this.riskHistory[this.riskHistory.length - 1];
        const risk = latest.risk;
        
        const riskClass = `risk-level-${risk.riskLevel.toLowerCase()}`;
        const riskEmoji = risk.riskLevel === 'HIGH' ? '🚨' : risk.riskLevel === 'MEDIUM' ? '⚠️' : 'ℹ️';
        
        latestAssessmentDiv.innerHTML = `
            <div class="${riskClass}">
                <strong>${riskEmoji} ${risk.riskLevel} Risk</strong><br>
                <span style="font-size: 0.8rem;">
                    Threat Score: ${risk.threatScore}/100<br>
                    Energy: ${risk.kineticEnergy.toFixed(1)} kilotons<br>
                    Damage Radius: ${risk.damageRadius.toFixed(1)} km<br>
                    Affected Population: ${risk.affectedPopulation.toLocaleString()}
                </span>
            </div>
        `;
    }
    
    refreshDashboard() {
        // Refresh from backend
        this.fetchAndRenderEventsFromBackend();
        
        // Update local dashboard
        this.updateDashboard();
        
        // Add refresh feedback
        const refreshBtn = document.getElementById('refreshEvents');
        if (refreshBtn) {
            const originalText = refreshBtn.innerHTML;
            refreshBtn.innerHTML = '<i class="fas fa-check"></i> Refreshed';
            setTimeout(() => {
                refreshBtn.innerHTML = originalText;
            }, 1000);
        }
    }
    
    createMoon() {
        const moonGeometry = new THREE.SphereGeometry(2, 16, 16);
        const moonMaterial = new THREE.MeshPhongMaterial({
            color: 0xAAAAA0,
            shininess: 30
        });
        
        this.moon = new THREE.Mesh(moonGeometry, moonMaterial);
        this.moon.castShadow = true;
        this.moon.receiveShadow = true;
        this.scene.add(this.moon);
    }
    
    createOrbits() {
        // Earth orbit - centered at origin (Sun position)
        const earthOrbitGeometry = new THREE.RingGeometry(this.earthDistance - 1, this.earthDistance + 1, 64);
        const earthOrbitMaterial = new THREE.MeshBasicMaterial({
            color: 0x444444,
            transparent: true,
            opacity: 0.3,
            side: THREE.DoubleSide
        });
        this.earthOrbit = new THREE.Mesh(earthOrbitGeometry, earthOrbitMaterial);
        this.earthOrbit.rotation.x = Math.PI / 2;
        this.earthOrbit.position.set(0, 0, 0); // Center at Sun position
        this.scene.add(this.earthOrbit);
        
        // Moon orbit - will be positioned relative to Earth
        const moonOrbitGeometry = new THREE.RingGeometry(this.moonDistance - 0.5, this.moonDistance + 0.5, 32);
        const moonOrbitMaterial = new THREE.MeshBasicMaterial({
            color: 0x666666,
            transparent: true,
            opacity: 0.2,
            side: THREE.DoubleSide
        });
        this.moonOrbit = new THREE.Mesh(moonOrbitGeometry, moonOrbitMaterial);
        this.moonOrbit.rotation.x = Math.PI / 2;
        this.moonOrbit.position.set(0, 0, 0); // Initial position, will be updated in animation
        this.scene.add(this.moonOrbit);
    }
    
    setupLighting() {
        // Ambient light
        const ambientLight = new THREE.AmbientLight(0x404040, 0.2);
        this.scene.add(ambientLight);
        
        // Sun light
        const sunLight = new THREE.PointLight(0xFFFFFF, 1, 1000);
        sunLight.position.set(0, 0, 0);
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.width = 2048;
        sunLight.shadow.mapSize.height = 2048;
        this.scene.add(sunLight);
    }
    
    createMeteoroid(position, direction, speed, size) {
        const meteoroidGeometry = new THREE.SphereGeometry(size, 8, 8);
        const meteoroidMaterial = new THREE.MeshPhongMaterial({
            color: 0x8B4513,
            shininess: 10
        });
        
        const meteoroid = new THREE.Mesh(meteoroidGeometry, meteoroidMaterial);
        meteoroid.position.copy(position);
        meteoroid.castShadow = true;
        
        // Store velocity and other properties
        meteoroid.velocity = direction.clone().multiplyScalar(speed);
        meteoroid.size = size;
        meteoroid.life = 1000; // frames until removal
        
        this.scene.add(meteoroid);
        this.meteoroids.push(meteoroid);
        
        // Update counter
        this.totalMeteoroidsCreated++;
        this.updateCountersDisplay();
        
        // Add to log
        this.addToAlertLog(`New meteoroid launched (Size: ${size})`, 'INFO');
        
        // Create trail
        this.createMeteoroidTrail(meteoroid);
        
        // Attempt to compute and display predicted impact location
        this.maybeMarkPredictedImpactForMeteoroid(meteoroid);
        
        // Perform AI risk assessment
        setTimeout(() => {
            this.assessMeteoroidRisk(meteoroid);
        }, 100); // Small delay to ensure meteoroid is fully initialized

        return meteoroid;
    }
    
    createMeteoroidTrail(meteoroid) {
        const trailGeometry = new THREE.BufferGeometry();
        
        // Create gradient trail material
        const trailMaterial = new THREE.LineBasicMaterial({
            color: 0xFF4500,
            transparent: true,
            opacity: 0.9,
            linewidth: 3
        });
        
        const maxTrailPoints = 30;
        const positions = new Float32Array(maxTrailPoints * 3);
        const colors = new Float32Array(maxTrailPoints * 3);
        
        // Initialize all points at meteoroid position
        for (let i = 0; i < maxTrailPoints; i++) {
            positions[i * 3] = meteoroid.position.x;
            positions[i * 3 + 1] = meteoroid.position.y;
            positions[i * 3 + 2] = meteoroid.position.z;
            
            // Create gradient colors (bright orange to dark red)
            const intensity = 1 - (i / maxTrailPoints);
            colors[i * 3] = 1.0 * intensity;     // R
            colors[i * 3 + 1] = 0.27 * intensity; // G
            colors[i * 3 + 2] = 0.0;              // B
        }
        
        trailGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        trailGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        
        const trail = new THREE.Line(trailGeometry, trailMaterial);
        trail.material.vertexColors = true;
        
        trail.meteoroid = meteoroid;
        trail.pointIndex = 0;
        trail.maxPoints = maxTrailPoints;
        
        // Add glow effect
        const glowGeometry = new THREE.BufferGeometry();
        const glowMaterial = new THREE.LineBasicMaterial({
            color: 0xFFAA00,
            transparent: true,
            opacity: 0.3,
            linewidth: 8
        });
        
        const glowPositions = new Float32Array(maxTrailPoints * 3);
        for (let i = 0; i < maxTrailPoints; i++) {
            glowPositions[i * 3] = meteoroid.position.x;
            glowPositions[i * 3 + 1] = meteoroid.position.y;
            glowPositions[i * 3 + 2] = meteoroid.position.z;
        }
        
        glowGeometry.setAttribute('position', new THREE.BufferAttribute(glowPositions, 3));
        const glowTrail = new THREE.Line(glowGeometry, glowMaterial);
        
        trail.glowTrail = glowTrail;
        this.scene.add(trail);
        this.scene.add(glowTrail);
        this.meteoroidTrails.push(trail);
    }
    
    updateMeteoroids() {
        for (let i = this.meteoroids.length - 1; i >= 0; i--) {
            const meteoroid = this.meteoroids[i];
            
            // Update position
            meteoroid.position.add(meteoroid.velocity);
            
            // Add slight rotation
            meteoroid.rotation.x += 0.1;
            meteoroid.rotation.y += 0.05;
            
            // Decrease life
            meteoroid.life--;
            
            // Check for collision with celestial bodies
            this.checkMeteoroidCollisions(meteoroid, i);
            
            // Remove if too far or life expired
            if (meteoroid.life <= 0 || meteoroid.position.length() > 1000) {
                this.removeMeteoroid(i);
            }
        }
        
        // Check proximity warnings
        this.checkProximityWarnings();

    // Update missiles (move them and check for interceptions)
    this.updateMissiles();
        
        // Update trails
        this.updateMeteoroidTrails();
    }
    
    updateMeteoroidTrails() {
        for (let i = this.meteoroidTrails.length - 1; i >= 0; i--) {
            const trail = this.meteoroidTrails[i];
            
            if (!trail.meteoroid || trail.meteoroid.life <= 0) {
                this.scene.remove(trail);
                if (trail.glowTrail) this.scene.remove(trail.glowTrail);
                this.meteoroidTrails.splice(i, 1);
                continue;
            }
            
            const positions = trail.geometry.attributes.position.array;
            const colors = trail.geometry.attributes.color.array;
            const meteoroid = trail.meteoroid;
            
            // Shift existing points and colors
            for (let j = positions.length - 3; j >= 3; j -= 3) {
                positions[j] = positions[j - 3];
                positions[j + 1] = positions[j - 2];
                positions[j + 2] = positions[j - 1];
                
                colors[j] = colors[j - 3];
                colors[j + 1] = colors[j - 2];
                colors[j + 2] = colors[j - 1];
            }
            
            // Add new point at meteoroid position
            positions[0] = meteoroid.position.x;
            positions[1] = meteoroid.position.y;
            positions[2] = meteoroid.position.z;
            
            // Add new color (bright orange at head)
            colors[0] = 1.0;     // R
            colors[1] = 0.5;    // G
            colors[2] = 0.0;    // B
            
            trail.geometry.attributes.position.needsUpdate = true;
            trail.geometry.attributes.color.needsUpdate = true;
            
            // Update glow trail
            if (trail.glowTrail) {
                const glowPositions = trail.glowTrail.geometry.attributes.position.array;
                for (let j = glowPositions.length - 3; j >= 3; j -= 3) {
                    glowPositions[j] = glowPositions[j - 3];
                    glowPositions[j + 1] = glowPositions[j - 2];
                    glowPositions[j + 2] = glowPositions[j - 1];
                }
                glowPositions[0] = meteoroid.position.x;
                glowPositions[1] = meteoroid.position.y;
                glowPositions[2] = meteoroid.position.z;
                trail.glowTrail.geometry.attributes.position.needsUpdate = true;
            }
            
            // Fade trail opacity based on meteoroid life
            const baseOpacity = Math.min(0.9, meteoroid.life / 100);
            trail.material.opacity = baseOpacity;
            if (trail.glowTrail) {
                trail.glowTrail.material.opacity = baseOpacity * 0.3;
            }
        }
    }
    
    checkMeteoroidCollisions(meteoroid, index) {
        const meteoroidPos = meteoroid.position;
        
        // Check collision with Sun
        if (meteoroidPos.distanceTo(this.sun.position) < 20 + meteoroid.size) {
            this.addToAlertLog(`Meteoroid vaporized by Sun`, 'WARNING');
            this.createExplosion(meteoroidPos, 0xFFFF00);
            this.removeMeteoroid(index);
            return;
        }
        
        // Check collision with Earth
        if (meteoroidPos.distanceTo(this.earth.position) < 8 + meteoroid.size) {
            this.showEarthImpactWarning(); // Trigger warning system
            
            // Add impact location to map
            const earthCenter = this.earth.position;
            const impactPoint = meteoroidPos.clone();
            const coords = this.convertToLatLng(impactPoint);
            this.addImpactMarker(coords.lat, coords.lng, 'impact', Date.now());
            
            // Add to dashboard
            this.addEventToDashboard('impact', coords.lat, coords.lng, `Earth impact detected - Size: ${meteoroid.size.toFixed(1)}`);
            
            // Create enhanced Earth impact explosion
            this.createExplosion(meteoroidPos, 0xFF4500, true);
            
            // Add Earth surface damage effect
            this.createEarthSurfaceDamage(impactPoint);
            
            this.removeMeteoroid(index);
            return;
        }
        
        // Check collision with Moon
        if (meteoroidPos.distanceTo(this.moon.position) < 2 + meteoroid.size) {
            this.addToAlertLog(`Meteoroid impact on Moon`, 'WARNING');
            this.createExplosion(meteoroidPos, 0xAAAAA0);
            this.removeMeteoroid(index);
            return;
        }
    }
    
    createExplosion(position, color, isEarthImpact = false) {
        const particleCount = isEarthImpact ? 50 : 20;
        const particles = new THREE.Group();
        
        // Create main explosion flash
        const flashGeometry = new THREE.SphereGeometry(2, 16, 16);
        const flashMaterial = new THREE.MeshBasicMaterial({
            color: color,
            transparent: true,
            opacity: 0.8
        });
        const flash = new THREE.Mesh(flashGeometry, flashMaterial);
        flash.position.copy(position);
        particles.add(flash);
        
        // Create expanding shockwave ring
        const shockwaveGeometry = new THREE.RingGeometry(0.1, 0.2, 16);
        const shockwaveMaterial = new THREE.MeshBasicMaterial({
            color: color,
            transparent: true,
            opacity: 0.6,
            side: THREE.DoubleSide
        });
        const shockwave = new THREE.Mesh(shockwaveGeometry, shockwaveMaterial);
        shockwave.position.copy(position);
        shockwave.lookAt(this.camera.position);
        particles.add(shockwave);
        
        // Create debris particles
        for (let i = 0; i < particleCount; i++) {
            const particleGeometry = new THREE.SphereGeometry(0.1 + Math.random() * 0.3, 4, 4);
            const particleMaterial = new THREE.MeshBasicMaterial({ 
                color: color,
                transparent: true,
                opacity: 0.8
            });
            const particle = new THREE.Mesh(particleGeometry, particleMaterial);
            
            particle.position.copy(position);
            particle.velocity = new THREE.Vector3(
                (Math.random() - 0.5) * 15,
                (Math.random() - 0.5) * 15,
                (Math.random() - 0.5) * 15
            );
            particle.life = 60;
            particle.rotationSpeed = new THREE.Vector3(
                Math.random() * 0.2,
                Math.random() * 0.2,
                Math.random() * 0.2
            );
            
            particles.add(particle);
        }
        
        // Add heat ring for Earth impacts
        if (isEarthImpact) {
            this.createEarthImpactHeatRing(position);
        }
        
        this.scene.add(particles);
        
        // Enhanced explosion animation
        const animateExplosion = () => {
            let allExpired = true;
            
            // Animate flash
            if (flash.life !== undefined) {
                flash.life--;
                flash.material.opacity = flash.life / 30;
                flash.scale.multiplyScalar(1.1);
                if (flash.life <= 0) allExpired = false;
            } else {
                flash.life = 30;
            }
            
            // Animate shockwave
            if (shockwave.life !== undefined) {
                shockwave.life--;
                shockwave.material.opacity = shockwave.life / 40;
                shockwave.scale.multiplyScalar(1.2);
                if (shockwave.life <= 0) allExpired = false;
            } else {
                shockwave.life = 40;
            }
            
            // Animate debris particles
            particles.children.forEach(particle => {
                if (particle.velocity && particle.life > 0) {
                    particle.position.add(particle.velocity);
                    particle.velocity.multiplyScalar(0.96); // Slow down
                    particle.life--;
                    particle.material.opacity = particle.life / 60;
                    
                    // Add rotation
                    if (particle.rotationSpeed) {
                        particle.rotation.add(particle.rotationSpeed);
                    }
                    
                    allExpired = false;
                }
            });
            
            if (allExpired) {
                this.scene.remove(particles);
            } else {
                requestAnimationFrame(animateExplosion);
            }
        };
        
        animateExplosion();
    }
    
    createEarthImpactHeatRing(impactPosition) {
        const heatRingGeometry = new THREE.RingGeometry(0.5, 1, 32);
        const heatRingMaterial = new THREE.MeshBasicMaterial({
            color: 0xFF4500,
            transparent: true,
            opacity: 0.8,
            side: THREE.DoubleSide
        });
        const heatRing = new THREE.Mesh(heatRingGeometry, heatRingMaterial);
        
        // Position heat ring on Earth surface
        const earthCenter = this.earth.position;
        const direction = new THREE.Vector3().subVectors(impactPosition, earthCenter).normalize();
        heatRing.position.copy(earthCenter).add(direction.clone().multiplyScalar(8.1));
        heatRing.lookAt(earthCenter);
        
        this.scene.add(heatRing);
        this.earthImpactEffects.push(heatRing);
        
        // Animate expanding heat ring
        const animateHeatRing = () => {
            heatRing.scale.multiplyScalar(1.15);
            heatRing.material.opacity *= 0.95;
            
            if (heatRing.material.opacity < 0.01) {
                this.scene.remove(heatRing);
                const index = this.earthImpactEffects.indexOf(heatRing);
                if (index > -1) this.earthImpactEffects.splice(index, 1);
            } else {
                requestAnimationFrame(animateHeatRing);
            }
        };
        
        animateHeatRing();
    }
    
    createEarthSurfaceDamage(impactPosition) {
        // Create a crater-like damage effect on Earth surface
        const craterGeometry = new THREE.SphereGeometry(1, 16, 16);
        const craterMaterial = new THREE.MeshBasicMaterial({
            color: 0x8B4513,
            transparent: true,
            opacity: 0.8
        });
        const crater = new THREE.Mesh(craterGeometry, craterMaterial);
        
        // Position crater on Earth surface
        const earthCenter = this.earth.position;
        const direction = new THREE.Vector3().subVectors(impactPosition, earthCenter).normalize();
        crater.position.copy(earthCenter).add(direction.clone().multiplyScalar(8.05));
        crater.lookAt(earthCenter);
        crater.scale.set(0.1, 0.1, 0.05); // Flatten the crater
        
        this.scene.add(crater);
        this.earthImpactEffects.push(crater);
        
        // Create smoke plume
        this.createSmokePlume(crater.position);
        
        // Animate crater formation
        const animateCrater = () => {
            crater.scale.multiplyScalar(1.05);
            crater.material.opacity *= 0.98;
            
            if (crater.material.opacity < 0.1) {
                this.scene.remove(crater);
                const index = this.earthImpactEffects.indexOf(crater);
                if (index > -1) this.earthImpactEffects.splice(index, 1);
            } else {
                requestAnimationFrame(animateCrater);
            }
        };
        
        animateCrater();
    }
    
    createSmokePlume(position) {
        const smokeGroup = new THREE.Group();
        
        // Create multiple smoke particles
        for (let i = 0; i < 15; i++) {
            const smokeGeometry = new THREE.SphereGeometry(0.3, 8, 8);
            const smokeMaterial = new THREE.MeshBasicMaterial({
                color: 0x696969,
                transparent: true,
                opacity: 0.6
            });
            const smoke = new THREE.Mesh(smokeGeometry, smokeMaterial);
            
            smoke.position.copy(position);
            smoke.position.add(new THREE.Vector3(
                (Math.random() - 0.5) * 2,
                Math.random() * 3,
                (Math.random() - 0.5) * 2
            ));
            
            smoke.velocity = new THREE.Vector3(
                (Math.random() - 0.5) * 0.5,
                Math.random() * 0.8 + 0.2,
                (Math.random() - 0.5) * 0.5
            );
            smoke.life = 120;
            smoke.scale.set(0.1, 0.1, 0.1);
            
            smokeGroup.add(smoke);
        }
        
        this.scene.add(smokeGroup);
        this.earthImpactEffects.push(smokeGroup);
        
        // Animate smoke
        const animateSmoke = () => {
            let allExpired = true;
            
            smokeGroup.children.forEach(smoke => {
                if (smoke.life > 0) {
                    smoke.position.add(smoke.velocity);
                    smoke.velocity.multiplyScalar(0.99);
                    smoke.life--;
                    smoke.material.opacity = smoke.life / 120;
                    smoke.scale.multiplyScalar(1.02);
                    allExpired = false;
                }
            });
            
            if (allExpired) {
                this.scene.remove(smokeGroup);
                const index = this.earthImpactEffects.indexOf(smokeGroup);
                if (index > -1) this.earthImpactEffects.splice(index, 1);
            } else {
                requestAnimationFrame(animateSmoke);
            }
        };
        
        animateSmoke();
    }
    
    removeMeteoroid(index) {
        const meteoroid = this.meteoroids[index];
        this.scene.remove(meteoroid);
        this.meteoroids.splice(index, 1);
    }
    
    clearAllMeteoroids() {
        // Remove all meteoroids
        this.meteoroids.forEach(meteoroid => {
            this.scene.remove(meteoroid);
        });
        this.meteoroids = [];
        
        // Remove all trails
        this.meteoroidTrails.forEach(trail => {
            this.scene.remove(trail);
        });
        this.meteoroidTrails = [];
        
        // Clear map markers if map exists
        if (this.map) {
            this.mapMarkers.forEach(marker => {
                this.map.removeLayer(marker);
            });
            this.mapMarkers = [];
        }
        
        // Clear impact locations
        this.impactLocations = [];
    }
    
    initializeWarningSystem() {
        // Update counters display
        this.updateCountersDisplay();
        
        // Create audio context for warning sounds
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) {
            console.log('Audio not supported');
        }

        // Dynamically load prediction helpers (if available) and attach to this instance
        this.predictModuleLoaded = false;
        try {
            import('./predictCollision.js')
                .then(mod => {
                    this.predictCollisionLinear = mod.predictCollisionLinear;
                    this.predictCollisionWithGravity = mod.predictCollisionWithGravity;
                    this.predictModuleLoaded = true;
                    console.log('predictCollision module loaded');
                })
                .catch(err => {
                    console.error('Failed to load predictCollision module:', err);
                });
        } catch (e) {
            // import() may not be supported in some environments; ignore
            console.warn('Dynamic import not supported in this environment');
        }
    }
    
    playWarningSound() {
        if (!this.audioContext) return;
        
        // Create warning beep sound
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        oscillator.frequency.setValueAtTime(800, this.audioContext.currentTime);
        oscillator.frequency.setValueAtTime(400, this.audioContext.currentTime + 0.1);
        oscillator.frequency.setValueAtTime(800, this.audioContext.currentTime + 0.2);
        
        gainNode.gain.setValueAtTime(0.3, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.3);
        
        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + 0.3);
    }
    
    showEarthImpactWarning() {
        this.earthImpactCount++;
        
        // Play warning sound
        this.playWarningSound();
        
        // Update impact number in warning
        document.getElementById('impactNumber').textContent = this.earthImpactCount;
        
        // Show warning alert
        const warningSystem = document.getElementById('warningSystem');
        warningSystem.style.display = 'block';
        this.warningActive = true;
        
        // Clear any existing timeout
        if (this.warningTimeout) {
            clearTimeout(this.warningTimeout);
        }
        
        // Hide warning after 3 seconds
        this.warningTimeout = setTimeout(() => {
            warningSystem.style.display = 'none';
            this.warningActive = false;
        }, 3000);
        
        // Add to alert log
        this.addToAlertLog(`Earth Impact #${this.earthImpactCount}`, 'CRITICAL');
        
        // Update counters
        this.updateCountersDisplay();
        
        // Make screen flash red briefly
        this.flashScreenRed();
    }
    
    addToAlertLog(message, severity = 'INFO') {
        const logMessages = document.getElementById('logMessages');
        const timestamp = new Date().toLocaleTimeString();
        
        const alertDiv = document.createElement('div');
        alertDiv.className = 'alert-message';
        
        let icon = '📝';
        let color = '#ffffff';
        
        switch(severity) {
            case 'CRITICAL':
                icon = '🚨';
                color = '#ff0000';
                break;
            case 'WARNING':
                icon = '⚠️';
                color = '#ff6600';
                break;
            case 'INFO':
                icon = '📡';
                color = '#00aaff';
                break;
        }
        
        alertDiv.innerHTML = `
            <span style="color: ${color};">${icon} ${timestamp}</span><br>
            <strong>${message}</strong>
        `;
        
        // Remove "no impacts" message if it exists
        if (logMessages.children.length === 1 && logMessages.children[0].style.color === 'rgb(136, 136, 136)') {
            logMessages.innerHTML = '';
        }
        
        // Add new message at top
        logMessages.insertBefore(alertDiv, logMessages.firstChild);
        
        // Keep only last 10 messages
        while (logMessages.children.length > 10) {
            logMessages.removeChild(logMessages.lastChild);
        }
    }
    
    updateCountersDisplay() {
        document.getElementById('earthImpacts').textContent = this.earthImpactCount;
        document.getElementById('totalMeteoroids').textContent = this.totalMeteoroidsCreated;
        document.getElementById('totalMeteoroidsStat').textContent = this.totalMeteoroidsCreated;
        document.getElementById('activeMeteoroids').textContent = this.meteoroids.length;
        document.getElementById('interceptedCount').textContent = this.missilesIntercepted;
    }
    
    flashScreenRed() {
        const flash = document.createElement('div');
        flash.style.position = 'fixed';
        flash.style.top = '0';
        flash.style.left = '0';
        flash.style.width = '100%';
        flash.style.height = '100%';
        flash.style.background = 'rgba(255, 0, 0, 0.3)';
        flash.style.zIndex = '150';
        flash.style.pointerEvents = 'none';
        flash.style.animation = 'flashRed 0.5s ease-out';
        
        // Add flash animation CSS if not already added
        if (!document.getElementById('flashAnimation')) {
            const style = document.createElement('style');
            style.id = 'flashAnimation';
            style.textContent = `
                @keyframes flashRed {
                    0% { opacity: 0; }
                    50% { opacity: 1; }
                    100% { opacity: 0; }
                }
            `;
            document.head.appendChild(style);
        }
        
        document.body.appendChild(flash);
        
        setTimeout(() => {
            document.body.removeChild(flash);
        }, 500);
    }
    
    checkProximityWarnings() {
        this.meteoroidsInRange = [];
        let closestDistance = Infinity;
        let closestMeteoroid = null;
        
        // Check each meteoroid's distance to Earth
        this.meteoroids.forEach(meteoroid => {
            const distanceToEarth = meteoroid.position.distanceTo(this.earth.position);
            
            if (distanceToEarth <= this.earthSafeZoneRadius) {
                this.meteoroidsInRange.push({
                    meteoroid: meteoroid,
                    distance: distanceToEarth
                });
                
                if (distanceToEarth < closestDistance) {
                    closestDistance = distanceToEarth;
                    closestMeteoroid = meteoroid;
                }
            }
            
            // Track near misses (meteoroids that get very close but don't impact)
            if (distanceToEarth <= 15 && distanceToEarth > 8 + meteoroid.size && !meteoroid._nearMissTracked) {
                const coords = this.convertToLatLng(meteoroid.position);
                this.addImpactMarker(coords.lat, coords.lng, 'nearmiss', Date.now());
                meteoroid._nearMissTracked = true;
                this.addToAlertLog(`Near miss detected at ${coords.lat.toFixed(1)}°N, ${coords.lng.toFixed(1)}°E`, 'WARNING');
                
                // Add to dashboard
                this.addEventToDashboard('nearmiss', coords.lat, coords.lng, `Near miss - Distance: ${distanceToEarth.toFixed(1)} units`);
            }
        });
        
        // Update threat level and display
        this.updateThreatLevel(closestDistance, closestMeteoroid);
        
        // Show proximity warning if meteoroids in danger zone
        if (this.meteoroidsInRange.length > 0 && closestDistance <= this.earthDangerZoneRadius) {
            this.showProximityWarning(closestDistance, closestMeteoroid);

            // Launch an interceptor missile for the closest meteoroid if not already targeted
            if (closestMeteoroid && !closestMeteoroid._interceptTargeted) {
                this.launchMissile(closestMeteoroid);
                closestMeteoroid._interceptTargeted = true;
            }
        } else {
            this.hideProximityWarning();
        }
        
        // Update safety monitor
        this.updateSafetyMonitor(closestDistance, closestMeteoroid);
    }
    
    updateThreatLevel(closestDistance, closestMeteoroid) {
        let newThreatLevel;
        
        if (closestDistance === Infinity) {
            newThreatLevel = 'SAFE';
        } else if (closestDistance <= this.earthDangerZoneRadius) {
            newThreatLevel = 'RED';
        } else if (closestDistance <= this.earthSafeZoneRadius) {
            newThreatLevel = 'YELLOW';
        } else {
            newThreatLevel = 'SAFE';
        }
        
        // Log threat level changes
        if (newThreatLevel !== this.currentThreatLevel) {
            const oldLevel = this.currentThreatLevel;
            this.currentThreatLevel = newThreatLevel;
            
            if (newThreatLevel === 'YELLOW' && oldLevel === 'SAFE') {
                this.addToAlertLog('Meteoroid entering Earth vicinity!', 'WARNING');
                this.playProximitySound();
            } else if (newThreatLevel === 'RED' && oldLevel === 'YELLOW') {
                this.addToAlertLog('CRITICAL: Meteoroid in danger zone!', 'CRITICAL');
                this.startContinuousDangerSound();
            } else if (newThreatLevel === 'SAFE' && oldLevel !== 'SAFE') {
                this.addToAlertLog('Threat cleared - Earth is safe', 'INFO');
                this.stopContinuousDangerSound();
            } else if (newThreatLevel === 'YELLOW' && oldLevel === 'RED') {
                this.stopContinuousDangerSound();
            }
        }
    }
    
    showProximityWarning(distance) {
        if (!this.proximityWarningActive) {
            this.proximityWarningActive = true;
            const proximityWarning = document.getElementById('proximityWarning');
            proximityWarning.style.display = 'block';
            
            // Clear any existing timeout
            if (this.proximityTimeout) {
                clearTimeout(this.proximityTimeout);
            }
        }
        
        // Update distance and threat level display
        document.getElementById('meteoroidDistance').textContent = Math.round(distance);
        document.getElementById('threatLevel').textContent = this.currentThreatLevel;
    }
    
    hideProximityWarning() {
        if (this.proximityWarningActive) {
            this.proximityWarningActive = false;
            
            // Hide with a slight delay to avoid flickering
            this.proximityTimeout = setTimeout(() => {
                const proximityWarning = document.getElementById('proximityWarning');
                proximityWarning.style.display = 'none';
            }, 1000);
        }
    }
    
    updateSafetyMonitor(closestDistance, closestMeteoroid) {
        const safetyStatus = document.getElementById('safetyStatus');
        const statusText = document.getElementById('statusText');
        const activeMeteoroids = document.getElementById('activeMeteoroids');
        const closestThreat = document.getElementById('closestThreat');
        
        // Update active meteoroid count
        if (activeMeteoroids) {
            activeMeteoroids.textContent = this.meteoroids.length;
        }
        
        // Update status based on threat level
        if (safetyStatus) {
            safetyStatus.className = 'safety-status';
            
            if (this.currentThreatLevel === 'SAFE') {
                safetyStatus.classList.add('status-safe');
                if (statusText) statusText.textContent = 'SAFE';
            } else if (this.currentThreatLevel === 'YELLOW') {
                safetyStatus.classList.add('status-warning');
                if (statusText) statusText.textContent = 'CAUTION';
            } else if (this.currentThreatLevel === 'RED') {
                safetyStatus.classList.add('status-danger');
                if (statusText) statusText.textContent = 'DANGER';
            }
        }
        
        // Update counters display
        this.updateCountersDisplay();
    }
    
    playProximitySound() {
        if (!this.audioContext) return;
        
        // Create proximity warning beep (lower pitch than impact warning)
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        oscillator.frequency.setValueAtTime(400, this.audioContext.currentTime);
        oscillator.frequency.setValueAtTime(300, this.audioContext.currentTime + 0.2);
        
        gainNode.gain.setValueAtTime(0.2, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.4);
        
        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + 0.4);
    }
    
    playDangerSound() {
        if (!this.audioContext) return;
        
        // Create urgent danger beep (higher pitch, more intense)
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        // Urgent high-pitched beep
        oscillator.frequency.setValueAtTime(900, this.audioContext.currentTime);
        oscillator.frequency.setValueAtTime(1200, this.audioContext.currentTime + 0.1);
        oscillator.frequency.setValueAtTime(900, this.audioContext.currentTime + 0.2);
        
        gainNode.gain.setValueAtTime(0.4, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.3);
        
        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + 0.3);
    }
    
    startContinuousDangerSound() {
        if (this.dangerSoundActive) return;
        
        this.dangerSoundActive = true;
        this.dangerBeepCount = 0;
        
        // Play initial danger sound
        this.playDangerSound();
        
        // Start continuous beeping every 1.5 seconds
        this.dangerSoundInterval = setInterval(() => {
            if (this.currentThreatLevel === 'RED' && this.audioContext) {
                this.dangerBeepCount++;
                
                // Vary beep intensity based on how long threat has been active
                const intensity = Math.min(0.5, 0.2 + (this.dangerBeepCount * 0.05));
                const frequency = 800 + (this.dangerBeepCount % 3) * 100; // Vary frequency
                
                this.playIntenseDangerBeep(frequency, intensity);
                
                // Add periodic log messages
                if (this.dangerBeepCount % 5 === 0) {
                    this.addToAlertLog(`ONGOING THREAT: Meteoroid still in danger zone (${this.dangerBeepCount} alerts)`, 'CRITICAL');
                }
            }
        }, 1500); // Beep every 1.5 seconds
        
        console.log('🚨 CONTINUOUS DANGER SOUND ACTIVATED - Earth Danger Zone Breach!');
    }
    
    stopContinuousDangerSound() {
        if (!this.dangerSoundActive) return;
        
        this.dangerSoundActive = false;
        
        if (this.dangerSoundInterval) {
            clearInterval(this.dangerSoundInterval);
            this.dangerSoundInterval = null;
        }
        
        // Play "all clear" sound
        this.playAllClearSound();
        
        console.log('✅ DANGER SOUND STOPPED - Threat cleared from Earth danger zone');
        this.dangerBeepCount = 0;
    }
    
    playIntenseDangerBeep(frequency, intensity) {
        if (!this.audioContext) return;
        
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        oscillator.frequency.setValueAtTime(frequency, this.audioContext.currentTime);
        oscillator.frequency.setValueAtTime(frequency + 200, this.audioContext.currentTime + 0.1);
        
        gainNode.gain.setValueAtTime(intensity, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.4);
        
        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + 0.4);
    }
    
    playAllClearSound() {
        if (!this.audioContext) return;
        
        // Play ascending "all clear" tone
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        oscillator.frequency.setValueAtTime(400, this.audioContext.currentTime);
        oscillator.frequency.linearRampToValueAtTime(600, this.audioContext.currentTime + 0.5);
        
        gainNode.gain.setValueAtTime(0.3, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.5);
        
        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + 0.5);
    }

    // --- Missile interception system ---
    launchMissile(targetMeteoroid) {
        if (!targetMeteoroid) return;

        this.missilesLaunched++;
        this.updateCountersDisplay();

        // Create missile mesh
        // Make missile more visible: larger, colored, emissive and with a glow/light
        const missileGeometry = new THREE.CylinderGeometry(0.4, 0.8, 3, 12);
        const missileMaterial = new THREE.MeshPhongMaterial({
            color: 0xFF5533,
            emissive: 0xFF2200,
            emissiveIntensity: 0.6,
            shininess: 50
        });
        const missile = new THREE.Mesh(missileGeometry, missileMaterial);
        missile.geometry.translate(0, 1.5, 0); // pivot at bottom

        // Start at Earth's position
        missile.position.copy(this.earth.position);
        missile.castShadow = true;

        // Add a small glowing sphere (visual thruster / headlight)
        const glowGeometry = new THREE.SphereGeometry(0.5, 8, 8);
        const glowMaterial = new THREE.MeshBasicMaterial({ color: 0xFFAA33, transparent: true, opacity: 0.9 });
        const glow = new THREE.Mesh(glowGeometry, glowMaterial);
        glow.position.set(0, 1.6, 0.0);
        missile.add(glow);

        // Attach a point light so the missile stands out
        try {
            const light = new THREE.PointLight(0xFFCC66, 1.0, 60);
            light.position.set(0, 1.6, 0.0);
            missile.add(light);
        } catch (e) {
            // If lights aren't supported, silently ignore
        }

        // Attach target reference
        missile.target = targetMeteoroid;
        missile.life = this.missileLife;
        missile.speed = this.missileSpeed;
        missile.interceptPoint = null; // if prediction available, set a lead point here

        // If prediction module is loaded, try to compute a linear intercept point
        try {
            if (this.predictModuleLoaded && this.predictCollisionLinear) {
                // predictCollisionLinear expects position p0 and velocity v in units/time
                const p0 = targetMeteoroid.position.clone();
                const v = targetMeteoroid.velocity ? targetMeteoroid.velocity.clone() : new THREE.Vector3(0,0,0);
                const earthPos = this.earth.position.clone();
                const result = this.predictCollisionLinear(p0, v, earthPos, 8, targetMeteoroid.size || 0, 120);
                if (result && result.willCollide && result.collisionPoint) {
                    missile.interceptPoint = result.collisionPoint.clone();
                }
            }
        } catch (e) {
            // ignore prediction errors and default to homing
            console.warn('Intercept prediction failed:', e);
        }

        this.scene.add(missile);
        this.missiles.push(missile);

        this.addToAlertLog('Interceptor missile launched!', 'INFO');
    }

    updateMissiles() {
        for (let i = this.missiles.length - 1; i >= 0; i--) {
            const missile = this.missiles[i];

            // Remove if life expired or scene removed
            if (!missile || missile.life <= 0 || !missile.target) {
                this.removeMissile(i);
                continue;
            }

            const target = missile.target;

            // If target was already removed, clean up
            if (target.life <= 0 || !this.meteoroids.includes(target)) {
                this.removeMissile(i);
                continue;
            }

            // Choose guidance point: interceptPoint (lead) if present, otherwise current target position
            const guidancePoint = missile.interceptPoint ? missile.interceptPoint : target.position;

            // Compute direction towards guidance point
            const dir = new THREE.Vector3().subVectors(guidancePoint, missile.position).normalize();

            // Move missile
            missile.position.add(dir.clone().multiplyScalar(missile.speed));

            // Orient missile to point at guidance point
            missile.lookAt(guidancePoint);

            // Decrease life
            missile.life--;

            // Collision check (simple distance check)
            const dist = missile.position.distanceTo(target.position);
            if (dist <= (target.size + this.missileSize)) {
                // Intercept succeeded
                this.missilesIntercepted++;
                this.addToAlertLog('MISSILE INTERCEPT: Meteoroid destroyed!', 'CRITICAL');
                this.createExplosion(target.position, 0xFF0000);
                this.updateCountersDisplay();

                // Remove meteoroid and missile
                const meteoroidIndex = this.meteoroids.indexOf(target);
                if (meteoroidIndex !== -1) this.removeMeteoroid(meteoroidIndex);
                // clear intercept flag
                if (target._interceptTargeted) delete target._interceptTargeted;
                this.removeMissile(i);
            }
        }
    }

    removeMissile(index) {
        const missile = this.missiles[index];
        if (missile) {
            this.scene.remove(missile);
        }
        this.missiles.splice(index, 1);
    }
    
    setupOrbitControls() {
        // Simple mouse controls for camera orbiting
        let isMouseDown = false;
        let mouseX = 0;
        let mouseY = 0;
        let cameraAngleX = 0;
        let cameraAngleY = 0;
        let lastTouchTime = 0;
        
        // Get the simulation container
        const container = document.getElementById('simulation-container');
        if (!container) return;
        
        // Prevent all default touch behaviors on the container
        const preventDefault = (e) => {
            e.preventDefault();
            e.stopPropagation();
        };
        
        // Restore default cursor behavior
        document.body.style.cursor = 'default';
        
        // Touch events with improved handling - only prevent default for simulation interactions
        container.addEventListener('touchstart', (e) => {
            const now = Date.now();
            if (now - lastTouchTime < 100) return; // Prevent double-tap zoom
            lastTouchTime = now;
            
            if (e.touches.length === 1) {
                isMouseDown = true;
                mouseX = e.touches[0].clientX;
                mouseY = e.touches[0].clientY;
                
                // Only prevent default for single touch on simulation container
                preventDefault(e);
            }
        }, { passive: false });
        
        container.addEventListener('touchmove', (e) => {
            if (isMouseDown && e.touches.length === 1) {
                const deltaX = e.touches[0].clientX - mouseX;
                const deltaY = e.touches[0].clientY - mouseY;
                
                cameraAngleX += deltaX * 0.01;
                cameraAngleY += deltaY * 0.01;
                
                // Limit vertical rotation
                cameraAngleY = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, cameraAngleY));
                
                const radius = 300;
                this.camera.position.x = radius * Math.cos(cameraAngleY) * Math.sin(cameraAngleX);
                this.camera.position.y = radius * Math.sin(cameraAngleY);
                this.camera.position.z = radius * Math.cos(cameraAngleY) * Math.cos(cameraAngleX);
                
                this.camera.lookAt(0, 0, 0);
                
                mouseX = e.touches[0].clientX;
                mouseY = e.touches[0].clientY;
                
                // Only prevent default when actually controlling camera
                preventDefault(e);
            }
        }, { passive: false });
        
        container.addEventListener('touchend', (e) => {
            if (isMouseDown) {
                preventDefault(e);
            }
            isMouseDown = false;
        });
        
        // Mouse events
        container.addEventListener('mousedown', (event) => {
            isMouseDown = true;
            mouseX = event.clientX;
            mouseY = event.clientY;
            preventDefault(event);
        });
        
        container.addEventListener('mouseup', (event) => {
            isMouseDown = false;
            preventDefault(event);
        });
        
        container.addEventListener('mousemove', (event) => {
            if (isMouseDown) {
                const deltaX = event.clientX - mouseX;
                const deltaY = event.clientY - mouseY;
                
                cameraAngleX += deltaX * 0.01;
                cameraAngleY += deltaY * 0.01;
                
                // Limit vertical rotation
                cameraAngleY = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, cameraAngleY));
                
                const radius = 300;
                this.camera.position.x = radius * Math.cos(cameraAngleY) * Math.sin(cameraAngleX);
                this.camera.position.y = radius * Math.sin(cameraAngleY);
                this.camera.position.z = radius * Math.cos(cameraAngleY) * Math.cos(cameraAngleX);
                
                this.camera.lookAt(0, 0, 0);
                
                mouseX = event.clientX;
                mouseY = event.clientY;
                preventDefault(event);
            }
        });
        
        // Zoom with mouse wheel - only for simulation container
        container.addEventListener('wheel', (event) => {
            const zoomSpeed = 0.1;
            const direction = event.deltaY > 0 ? 1 : -1;
            
            this.camera.position.multiplyScalar(1 + direction * zoomSpeed);
            
            // Limit zoom
            const distance = this.camera.position.length();
            if (distance < 50) {
                this.camera.position.normalize().multiplyScalar(50);
            } else if (distance > 1000) {
                this.camera.position.normalize().multiplyScalar(1000);
            }
            
            preventDefault(event);
        });
        
        // Prevent context menu on right-click
        container.addEventListener('contextmenu', (event) => {
            preventDefault(event);
        });
        
        // Prevent double-tap zoom on mobile
        container.addEventListener('touchend', (e) => {
            const now = Date.now();
            if (now - lastTouchTime < 300) {
                preventDefault(e);
            }
            lastTouchTime = now;
        }, { passive: false });
    }
    
    setupClickToSimulate() {
        const container = document.getElementById('simulation-container');
        if (!container) return;
        
        // Add click handler for asteroid simulation
        container.addEventListener('click', (event) => {
            this.handleClickToSimulate(event);
        });
        
        // Add touch handler for mobile
        container.addEventListener('touchend', (event) => {
            if (event.touches.length === 0) { // Only on touch end
                this.handleClickToSimulate(event);
            }
        });
    }
    
    handleClickToSimulate(event) {
        // Get mouse/touch position
        const rect = event.target.getBoundingClientRect();
        const mouse = new THREE.Vector2();
        
        if (event.touches && event.touches.length > 0) {
            mouse.x = ((event.touches[0].clientX - rect.left) / rect.width) * 2 - 1;
            mouse.y = -((event.touches[0].clientY - rect.top) / rect.height) * 2 + 1;
        } else {
            mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        }
        
        // Create raycaster
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(mouse, this.camera);
        
        // Check intersection with Earth
        const intersects = raycaster.intersectObject(this.earth);
        
        if (intersects.length > 0) {
            const intersection = intersects[0];
            this.simulateAsteroidStrike(intersection.point);
        }
    }
    
    simulateAsteroidStrike(impactPoint) {
        // Create asteroid coming from space towards the clicked point
        const earthCenter = this.earth.position;
        const direction = new THREE.Vector3().subVectors(impactPoint, earthCenter).normalize();
        
        // Position asteroid at edge of simulation, coming towards Earth
        const asteroidDistance = 150 + Math.random() * 50;
        const asteroidPosition = new THREE.Vector3()
            .copy(impactPoint)
            .add(direction.clone().multiplyScalar(-asteroidDistance));
        
        // Add some randomness to trajectory
        const randomOffset = new THREE.Vector3(
            (Math.random() - 0.5) * 20,
            (Math.random() - 0.5) * 20,
            (Math.random() - 0.5) * 20
        );
        asteroidPosition.add(randomOffset);
        
        // Calculate direction towards impact point
        const asteroidDirection = new THREE.Vector3()
            .subVectors(impactPoint, asteroidPosition)
            .normalize();
        
        // Random asteroid properties
        const size = 1 + Math.random() * 3; // 1-4 units
        const speed = 1 + Math.random() * 2; // 1-3 units per frame
        
        // Create the asteroid
        const meteoroid = this.createMeteoroid(asteroidPosition, asteroidDirection, speed, size);
        
        // Mark as user-created
        meteoroid.isUserCreated = true;
        meteoroid.targetPoint = impactPoint.clone();
        
        // Add visual indicator at target point
        this.createTargetIndicator(impactPoint);
        
        // Add to dashboard
        const coords = this.convertToLatLng(impactPoint);
        this.addEventToDashboard('predicted', coords.lat, coords.lng, `User-simulated asteroid strike - Size: ${size.toFixed(1)}`);
        
        // Add to alert log
        this.addToAlertLog(`Asteroid strike simulated at ${coords.lat.toFixed(1)}°N, ${coords.lng.toFixed(1)}°E`, 'INFO');
    }
    
    createTargetIndicator(position) {
        // Create a pulsing target indicator
        const indicatorGeometry = new THREE.RingGeometry(0.5, 1, 16);
        const indicatorMaterial = new THREE.MeshBasicMaterial({
            color: 0xFF0000,
            transparent: true,
            opacity: 0.8,
            side: THREE.DoubleSide
        });
        const indicator = new THREE.Mesh(indicatorGeometry, indicatorMaterial);
        
        // Position on Earth surface
        const earthCenter = this.earth.position;
        const direction = new THREE.Vector3().subVectors(position, earthCenter).normalize();
        indicator.position.copy(earthCenter).add(direction.clone().multiplyScalar(8.1));
        indicator.lookAt(earthCenter);
        
        this.scene.add(indicator);
        
        // Animate pulsing effect
        const animateIndicator = () => {
            indicator.scale.multiplyScalar(1.05);
            indicator.material.opacity *= 0.95;
            indicator.rotation.z += 0.1;
            
            if (indicator.material.opacity < 0.01) {
                this.scene.remove(indicator);
            } else {
                requestAnimationFrame(animateIndicator);
            }
        };
        
        animateIndicator();
    }
    
    setupResetSimulation() {
        // Add reset button to the UI
        const resetBtn = document.getElementById('reset');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                this.resetSimulation();
            });
        }
    }
    
    async resetSimulation() {
        // Clear all meteoroids
        this.clearAllMeteoroids();
        
        // Reset counters
        this.earthImpactCount = 0;
        this.missilesLaunched = 0;
        this.missilesIntercepted = 0;
        this.totalMeteoroidsCreated = 0;
        
        // Reset dashboard
        this.eventStats = {
            total: 0,
            impacts: 0,
            nearMisses: 0,
            predictions: 0
        };
        this.recentEvents = [];
        
        // Clear impact effects
        this.earthImpactEffects.forEach(effect => {
            this.scene.remove(effect);
        });
        this.earthImpactEffects = [];
        
        // Clear backend events
        try {
            await fetch(`${this.apiBaseUrl}/events`, { method: 'DELETE' });
            this.addToAlertLog('Backend events cleared', 'INFO');
        } catch (error) {
            console.error('Failed to clear backend events:', error);
        }
        
        // Update displays
        this.updateCountersDisplay();
        this.updateDashboard();
        
        // Add reset confirmation
        this.addToAlertLog('Simulation reset - All events cleared', 'INFO');
        
        // Reset Earth position
        this.earthAngle = 0;
        this.moonAngle = 0;
        this.updatePositions();
    }
    
    initializeAIRiskAssessment() {
        // AI risk assessment parameters
        this.riskAssessment = {
            impactEnergyThresholds: {
                low: 1000,      // kilotons
                medium: 10000,  // kilotons
                high: 100000    // kilotons
            },
            damageRadiusMultipliers: {
                low: 5,         // km per kiloton
                medium: 8,      // km per kiloton
                high: 12        // km per kiloton
            },
            populationDensity: {
                urban: 0.3,     // 30% of Earth surface
                suburban: 0.4,  // 40% of Earth surface
                rural: 0.3      // 30% of Earth surface
            }
        };
        
        // Risk assessment history
        this.riskHistory = [];
        this.maxRiskHistory = 50;
    }
    
    calculateImpactRisk(meteoroid) {
        // Calculate kinetic energy (simplified formula)
        const mass = (4/3) * Math.PI * Math.pow(meteoroid.size, 3) * 3000; // kg (density ~3000 kg/m³)
        const velocity = meteoroid.velocity.length() * 1000; // m/s (convert from simulation units)
        const kineticEnergy = 0.5 * mass * Math.pow(velocity, 2); // Joules
        
        // Convert to kilotons of TNT (1 kt = 4.184 × 10^12 J)
        const kilotons = kineticEnergy / (4.184 * Math.pow(10, 12));
        
        // Determine risk level
        let riskLevel = 'LOW';
        if (kilotons >= this.riskAssessment.impactEnergyThresholds.high) {
            riskLevel = 'HIGH';
        } else if (kilotons >= this.riskAssessment.impactEnergyThresholds.medium) {
            riskLevel = 'MEDIUM';
        }
        
        // Calculate damage radius
        const damageRadius = this.calculateDamageRadius(kilotons, riskLevel);
        
        // Estimate affected population
        const affectedPopulation = this.estimateAffectedPopulation(damageRadius, meteoroid.position);
        
        // Calculate threat score (0-100)
        const threatScore = this.calculateThreatScore(kilotons, damageRadius, affectedPopulation);
        
        return {
            kineticEnergy: kilotons,
            riskLevel: riskLevel,
            damageRadius: damageRadius,
            affectedPopulation: affectedPopulation,
            threatScore: threatScore,
            timestamp: Date.now()
        };
    }
    
    calculateDamageRadius(kilotons, riskLevel) {
        const multiplier = this.riskAssessment.damageRadiusMultipliers[riskLevel.toLowerCase()];
        return Math.sqrt(kilotons) * multiplier;
    }
    
    estimateAffectedPopulation(damageRadius, position) {
        // Convert 3D position to approximate Earth coordinates
        const coords = this.convertToLatLng(position);
        
        // Simple population density estimation based on latitude
        let baseDensity = 0;
        if (Math.abs(coords.lat) < 30) {
            baseDensity = 0.4; // Tropical/subtropical - higher density
        } else if (Math.abs(coords.lat) < 60) {
            baseDensity = 0.3; // Temperate - medium density
        } else {
            baseDensity = 0.1; // Polar - lower density
        }
        
        // Calculate affected area (π * r²)
        const affectedArea = Math.PI * Math.pow(damageRadius, 2);
        
        // Estimate population (people per km² varies by region)
        const peoplePerKm2 = baseDensity * 100; // Simplified global average
        const affectedPopulation = Math.round(affectedArea * peoplePerKm2);
        
        return Math.max(0, affectedPopulation);
    }
    
    calculateThreatScore(kilotons, damageRadius, affectedPopulation) {
        // Normalize factors (0-100 scale)
        const energyScore = Math.min(100, (kilotons / 1000) * 10);
        const radiusScore = Math.min(100, damageRadius * 2);
        const populationScore = Math.min(100, affectedPopulation / 10000);
        
        // Weighted average
        const threatScore = (energyScore * 0.4) + (radiusScore * 0.3) + (populationScore * 0.3);
        
        return Math.round(threatScore);
    }
    
    assessMeteoroidRisk(meteoroid) {
        const risk = this.calculateImpactRisk(meteoroid);
        
        // Store in risk history
        this.riskHistory.push({
            meteoroidId: meteoroid.id || Date.now(),
            risk: risk,
            position: meteoroid.position.clone(),
            velocity: meteoroid.velocity.clone(),
            size: meteoroid.size
        });
        
        // Keep only recent history
        if (this.riskHistory.length > this.maxRiskHistory) {
            this.riskHistory.shift();
        }
        
        // Update dashboard with risk assessment
        this.updateRiskDashboard(risk, meteoroid);
        
        return risk;
    }
    
    updateRiskDashboard(risk, meteoroid) {
        // Add risk assessment to alert log
        const riskEmoji = risk.riskLevel === 'HIGH' ? '🚨' : risk.riskLevel === 'MEDIUM' ? '⚠️' : 'ℹ️';
        const riskMessage = `${riskEmoji} Risk Assessment: ${risk.riskLevel} (Score: ${risk.threatScore}/100) - Energy: ${risk.kineticEnergy.toFixed(1)}kt, Radius: ${risk.damageRadius.toFixed(1)}km, Population: ${risk.affectedPopulation.toLocaleString()}`;
        
        this.addToAlertLog(riskMessage, risk.riskLevel === 'HIGH' ? 'CRITICAL' : risk.riskLevel === 'MEDIUM' ? 'WARNING' : 'INFO');
        
        // Add to dashboard events
        const coords = this.convertToLatLng(meteoroid.position);
        this.addEventToDashboard('predicted', coords.lat, coords.lng, `Risk: ${risk.riskLevel} (${risk.threatScore}/100) - ${risk.kineticEnergy.toFixed(1)}kt`);
    }
    
    getGlobalRiskSummary() {
        if (this.riskHistory.length === 0) {
            return {
                totalAssessments: 0,
                averageRisk: 'LOW',
                highestThreat: 0,
                totalEnergy: 0,
                totalAffectedPopulation: 0
            };
        }
        
        const totalAssessments = this.riskHistory.length;
        const totalEnergy = this.riskHistory.reduce((sum, item) => sum + item.risk.kineticEnergy, 0);
        const totalAffectedPopulation = this.riskHistory.reduce((sum, item) => sum + item.risk.affectedPopulation, 0);
        const highestThreat = Math.max(...this.riskHistory.map(item => item.risk.threatScore));
        
        // Calculate average risk level
        const riskCounts = this.riskHistory.reduce((counts, item) => {
            counts[item.risk.riskLevel] = (counts[item.risk.riskLevel] || 0) + 1;
            return counts;
        }, {});
        
        let averageRisk = 'LOW';
        if (riskCounts.HIGH > totalAssessments * 0.3) {
            averageRisk = 'HIGH';
        } else if (riskCounts.MEDIUM > totalAssessments * 0.3) {
            averageRisk = 'MEDIUM';
        }
        
        return {
            totalAssessments,
            averageRisk,
            highestThreat,
            totalEnergy: Math.round(totalEnergy),
            totalAffectedPopulation
        };
    }
    
    setupControls() {
        const playPauseBtn = document.getElementById('playPause');
        const resetBtn = document.getElementById('reset');
        const speedSlider = document.getElementById('speed');
        const speedValue = document.getElementById('speedValue');
        const showOrbitsCheckbox = document.getElementById('showOrbits');
        
        playPauseBtn.addEventListener('click', () => {
            this.isPlaying = !this.isPlaying;
            playPauseBtn.innerHTML = this.isPlaying ? '<i class="fas fa-pause"></i> Pause' : '<i class="fas fa-play"></i> Play';
        });
        
        resetBtn.addEventListener('click', () => {
            this.earthAngle = 0;
            this.moonAngle = 0;
            this.updatePositions();
        });
        
        speedSlider.addEventListener('input', (e) => {
            this.speed = parseFloat(e.target.value);
            speedValue.textContent = this.speed.toFixed(1) + 'x';
        });
        
        showOrbitsCheckbox.addEventListener('change', (e) => {
            this.showOrbits = e.target.checked;
            this.earthOrbit.visible = this.showOrbits;
            this.moonOrbit.visible = this.showOrbits;
        });
        
        // Meteoroid controls
        this.setupMeteoroidControls();
    }
    
    setupMeteoroidControls() {
        const addMeteoroidBtn = document.getElementById('addMeteoroid');
        const clearMeteoroidsBtn = document.getElementById('clearMeteoroids');
        const meteoroidCSVInput = document.getElementById('meteoroidCSV');
        
        // Value display updates
        const sliders = [
            { id: 'meteoroidX', valueId: 'meteoroidXValue' },
            { id: 'meteoroidY', valueId: 'meteoroidYValue' },
            { id: 'meteoroidZ', valueId: 'meteoroidZValue' },
            { id: 'directionX', valueId: 'directionXValue' },
            { id: 'directionY', valueId: 'directionYValue' },
            { id: 'directionZ', valueId: 'directionZValue' },
            { id: 'meteoroidSpeed', valueId: 'meteoroidSpeedValue' },
            { id: 'meteoroidSize', valueId: 'meteoroidSizeValue' }
        ];
        
        sliders.forEach(slider => {
            const element = document.getElementById(slider.id);
            const valueDisplay = document.getElementById(slider.valueId);
            
            if (element && valueDisplay) {
                // Set initial value
                valueDisplay.textContent = element.value;
                
                element.addEventListener('input', (e) => {
                    valueDisplay.textContent = e.target.value;
                });
            }
        });
        
        addMeteoroidBtn.addEventListener('click', () => {
            const position = new THREE.Vector3(
                parseFloat(document.getElementById('meteoroidX').value),
                parseFloat(document.getElementById('meteoroidY').value),
                parseFloat(document.getElementById('meteoroidZ').value)
            );
            
            const direction = new THREE.Vector3(
                parseFloat(document.getElementById('directionX').value),
                parseFloat(document.getElementById('directionY').value),
                parseFloat(document.getElementById('directionZ').value)
            );
            
            const speed = parseFloat(document.getElementById('meteoroidSpeed').value);
            const size = parseFloat(document.getElementById('meteoroidSize').value);
            
            this.createMeteoroid(position, direction, speed, size);
        });
        
        clearMeteoroidsBtn.addEventListener('click', () => {
            this.clearAllMeteoroids();
        });
        
        // Add reset simulation functionality
        this.setupResetSimulation();

        // CSV load handler
        if (meteoroidCSVInput) {
            meteoroidCSVInput.addEventListener('change', (e) => {
                const file = e.target.files && e.target.files[0];
                if (!file) return;

                const reader = new FileReader();
                reader.onload = (ev) => {
                    try {
                        const text = ev.target.result;
                        const rows = this.parseCSV(text);
                        let created = 0;
                        rows.forEach(r => {
                            // Expected keys (if header): posX,posY,posZ,dirX,dirY,dirZ,speed,size
                            const posX = parseFloat(r.posX ?? r[0]);
                            const posY = parseFloat(r.posY ?? r[1]);
                            const posZ = parseFloat(r.posZ ?? r[2]);
                            const dirX = parseFloat(r.dirX ?? r[3]);
                            const dirY = parseFloat(r.dirY ?? r[4]);
                            const dirZ = parseFloat(r.dirZ ?? r[5]);
                            const speed = parseFloat(r.speed ?? r[6]) || 1;
                            const size = parseFloat(r.size ?? r[7]) || 1;

                            if (Number.isFinite(posX) && Number.isFinite(posY) && Number.isFinite(posZ)) {
                                const position = new THREE.Vector3(posX, posY, posZ);
                                const direction = new THREE.Vector3(dirX || 0, dirY || 0, dirZ || 0);
                                this.createMeteoroid(position, direction, speed, size);
                                created++;
                            }
                        });
                        this.addToAlertLog(`Loaded ${created} meteoroids from CSV`, 'INFO');
                    } catch (err) {
                        console.error('Failed to parse CSV:', err);
                        this.addToAlertLog('CSV load failed', 'WARNING');
                    }
                };
                reader.readAsText(file);
                // clear input to allow reloading same file later
                meteoroidCSVInput.value = '';
            });
        }
    }

    // Simple CSV parser supporting optional header row. Returns array of objects (if header) or arrays (if no header)
    parseCSV(text) {
        const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0 && !l.startsWith('#'));
        if (lines.length === 0) return [];

        const sep = lines[0].includes(',') ? ',' : /\s+/;
        const firstCols = lines[0].split(sep).map(c => c.trim());
        const hasHeader = firstCols.some(c => /[a-zA-Z]/.test(c));

        const rows = [];
        let start = 0;
        let headers = null;
        if (hasHeader) {
            headers = firstCols.map(h => h.replace(/\uFEFF/g, '')); // trim BOM if present
            start = 1;
        }
        for (let i = start; i < lines.length; i++) {
            const cols = lines[i].split(sep).map(c => c.trim());
            if (hasHeader) {
                const obj = {};
                headers.forEach((h, idx) => obj[h] = cols[idx]);
                rows.push(obj);
            } else {
                rows.push(cols);
            }
        }
        return rows;
    }
    
    updatePositions() {
        // Update Earth position
        this.earth.position.x = Math.cos(this.earthAngle) * this.earthDistance;
        this.earth.position.z = Math.sin(this.earthAngle) * this.earthDistance;
        
        // Rotate Earth
        this.earth.rotation.y += 0.05 * this.speed;
        
        // Update Moon position (relative to Earth)
        const moonX = this.earth.position.x + Math.cos(this.moonAngle) * this.moonDistance;
        const moonZ = this.earth.position.z + Math.sin(this.moonAngle) * this.moonDistance;
        this.moon.position.set(moonX, 0, moonZ);
        
        // Update moon orbit position to follow Earth
        this.moonOrbit.position.copy(this.earth.position);
        
        // Ensure Earth orbit stays centered at Sun (origin)
        this.earthOrbit.position.set(0, 0, 0);
        
        // Rotate Sun
        this.sun.rotation.y += 0.02 * this.speed;
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        
        if (this.isPlaying) {
            // Earth orbits the Sun (1 year ≈ 365 frames at 60fps = ~6 seconds)
            this.earthAngle += 0.017 * this.speed; // Earth year
            
            // Moon orbits Earth (1 month ≈ 30 frames = ~0.5 seconds)
            this.moonAngle += 0.2 * this.speed; // Moon month
            
            this.updatePositions();
            
            // Update meteoroids
            this.updateMeteoroids();
            
            // Update simulation info panel
            this.updateSimulationInfo();
        }
        
        this.renderer.render(this.scene, this.camera);
    }
    
    updateSimulationInfo() {
        // Update simulation time
        const simulationTimeElement = document.getElementById('simulationTime');
        if (simulationTimeElement) {
            const currentTime = Math.floor(this.earthAngle / (2 * Math.PI) * 365);
            simulationTimeElement.textContent = currentTime;
        }
        
        // Update camera distance
        const cameraDistanceElement = document.getElementById('cameraDistance');
        if (cameraDistanceElement) {
            const distance = Math.round(this.camera.position.length());
            cameraDistanceElement.textContent = distance;
        }
        
        // Update orbit speeds
        const earthOrbitElement = document.getElementById('earthOrbitSpeed');
        if (earthOrbitElement) {
            earthOrbitElement.textContent = Math.round(365 / this.speed);
        }
        
        const moonOrbitElement = document.getElementById('moonOrbitSpeed');
        if (moonOrbitElement) {
            moonOrbitElement.textContent = Math.round(28 / this.speed);
        }
    }
    
    onWindowResize() {
        // Get the container dimensions instead of window
        const container = document.getElementById('simulation-container');
        if (container) {
            // Force container to have correct dimensions
            const rect = container.getBoundingClientRect();
            const width = rect.width;
            const height = rect.height;
            
            this.camera.aspect = width / height;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(width, height);
        } else {
            // Fallback to window dimensions
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        }
    }
}


// Global touch and scroll prevention
document.addEventListener('DOMContentLoaded', () => {
    // Prevent zoom on double-tap
    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => {
        const now = (new Date()).getTime();
        if (now - lastTouchEnd <= 300) {
            e.preventDefault();
        }
        lastTouchEnd = now;
    }, { passive: false });
    
    // Prevent zoom on pinch
    document.addEventListener('gesturestart', (e) => {
        e.preventDefault();
    }, { passive: false });
    
    document.addEventListener('gesturechange', (e) => {
        e.preventDefault();
    }, { passive: false });
    
    document.addEventListener('gestureend', (e) => {
        e.preventDefault();
    }, { passive: false });
    
    // Prevent context menu
    document.addEventListener('contextmenu', (e) => {
        e.preventDefault();
    });
    
    // Prevent text selection
    document.addEventListener('selectstart', (e) => {
        e.preventDefault();
    });
    
    // Prevent drag
    document.addEventListener('dragstart', (e) => {
        e.preventDefault();
    });
    
    // Prevent wheel zoom only in simulation container
    const simulationContainer = document.getElementById('simulation-container');
    if (simulationContainer) {
        simulationContainer.addEventListener('wheel', (e) => {
            // Allow wheel events in simulation container for zooming
            // This is handled by the simulation's own wheel handler
        }, { passive: false });
    }
});

// Initialize the simulation when the page loads
window.addEventListener('DOMContentLoaded', () => {
    // Defensive removal: remove the collision prediction section if it exists
    try {
        const cp = document.getElementById('collisionPrediction');
        if (cp && cp.parentNode) cp.parentNode.removeChild(cp);
    } catch (e) {
        // ignore
    }

    new SolarSystemSimulation();
});