

import {useEffect, useRef} from 'react'
import * as THREE from 'three'

function Sphere({videoref, cameraOn, handDataRef, soundRef, sphereResetRef}) {
    const mountRef = useRef(null)


    useEffect(() => {
        if (!videoref.current) return 

        const container = mountRef.current
        const targetCenter = new THREE.Vector2(0.5, 0.5)
        const previousCenter = new THREE.Vector2(0.5, 0.5)

        function handleMouseMove(event) {
            const rect = container.getBoundingClientRect()

            const x = (event.clientX - rect.left) / rect.width
            const y = 1 - (event.clientY - rect.top) / rect.height

            targetCenter.set(
                THREE.MathUtils.clamp(x, 0, 1),
                THREE.MathUtils.clamp(y, 0, 1)
            )
        }

        if (!cameraOn) {
            window.addEventListener('pointermove', handleMouseMove)
        }


        const video = videoref.current

        const scene = new THREE.Scene()

        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10)

        camera.position.z = 1


        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })

        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
        renderer.setSize(container.clientWidth, container.clientHeight)

        renderer.setClearColor(0x000000,0)
        renderer.outputColorSpace = THREE.SRGBColorSpace
        container.appendChild(renderer.domElement)

        //video texture
        
        let videoTexture

        if (cameraOn) {
            videoTexture = new THREE.VideoTexture(video)
        } else {
            videoTexture = new THREE.TextureLoader().load(
                './reflections-interest.png'
            )
        }

         
        videoTexture.colorSpace = THREE.SRGBColorSpace
        videoTexture.minFilter = THREE.LinearFilter
        videoTexture.magFilter = THREE.LinearFilter
        videoTexture.generateMipmaps = false

        // shaders 
        const material = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms: {
                uVideo: {value: videoTexture},
                uResolution: {value: new THREE.Vector2(
                    container.clientWidth, container.clientHeight
                )},
                uCenter: {value: new THREE.Vector2(0.5, 0.5)},
                uRadius: {
                    value: 0.20
                },
                uMirror: {
                    value: cameraOn ? 1.0 : 0.0
                }
            },
            
        vertexShader:  `
                varying vec2 vUv;

                void main() {
                    vUv = uv;

                    gl_Position = projectionMatrix *
                                  modelViewMatrix *
                                  vec4(position, 1.0);
                }
            `,  
            
            fragmentShader: `
                uniform sampler2D uVideo;
                uniform vec2 uResolution;
                uniform vec2 uCenter;
                uniform float uRadius;
                uniform float uMirror;

                varying vec2 vUv;

                void main() {
                    //center of sphere
                    vec2 center = uCenter;


                    // Make the sphere circular on any screen
                    vec2 p = vUv - center;

                    float aspect = uResolution.x / uResolution.y;

                    p.x *= aspect;

                    // Sphere radius
                    float radius = uRadius;

                    float distanceFromCenter = length(p);

                    // Determine where the sphere ends
                    float mask = 1.0 - smoothstep(
                        radius - 0.003,
                        radius + 0.003,
                        distanceFromCenter
                    );

                    // hide everything outside the sphere
                    if (mask < 0.001) {
                        gl_FragColor = vec4(0.0);
                        return;
                    }

                    // normalize distance from center
                    float r = clamp(
                        distanceFromCenter / radius,
                        0.0,
                        1.0
                    );

                    float z = sqrt(max(0.0, 1.0  -  r * r));

                    vec3 entryPoint = vec3(
                        p.x / radius,
                        p.y / radius,
                        z
                    );

                    vec3 normal = normalize(entryPoint);

                    vec3 incident = vec3(0.0,0.0,-1.0);

                    vec3 insideDirection = normalize(refract(incident, normal, 1.0/1.5));

                    float insideDistance = -2.0 * dot(
                        entryPoint, insideDirection
                    );

                    vec3 exitPoint = entryPoint + insideDirection * insideDistance;

                    vec3 exitNormal = normalize(exitPoint);

                    vec3 outgoingDirection = normalize(
                        refract(
                            insideDirection, 
                            -exitNormal,
                            1.5
                        )
                    );

                    float backgroundPlaneZ = -2.0;

                    float distanceToBackground = 
                        (exitPoint.z - backgroundPlaneZ) / max(-outgoingDirection.z, 0.05);

                    vec2 backgroundHit = exitPoint.xy + outgoingDirection.xy * distanceToBackground;

                    vec2 refractionOffset = (backgroundHit - entryPoint.xy) * radius;

                    vec2 refractedUV = vUv + vec2(
                        refractionOffset.x / aspect,
                        refractionOffset.y
                    );

                    vec2 normalSampleUV = refractedUV;
                    normalSampleUV.x = mix(
                        normalSampleUV.x,
                        1.0 - normalSampleUV.x,
                        uMirror
                    );


                    vec2 invertedDisplayUV = 2.0 * center - refractedUV;

                    vec2 invertedSampleUV = invertedDisplayUV;

                    invertedSampleUV.x = mix(
                        invertedSampleUV.x,
                        1.0 - invertedSampleUV.x,
                        uMirror
                    );

                    float inversion = smoothstep(
                        0.10, 0.55, uRadius
                    );

                    vec2 sampleUV = mix(
                        normalSampleUV,
                        invertedSampleUV,
                        inversion
                    );

                    // Chromatic aberration
                    // Red, green, and blue light separate slightly
                    vec2 direction = normalize(
                        vec2(-p.x / aspect, p.y) + vec2(0.00001)
                    );

                    vec2 fringe = direction * 0.006 * r * r;

                    float red = texture2D(
                        uVideo,
                        sampleUV + fringe
                    ).r;

                    float green = texture2D(
                        uVideo,
                        sampleUV
                    ).g;

                    float blue = texture2D(
                        uVideo,
                        sampleUV - fringe
                    ).b;

                    vec3 color = vec3(red, green, blue);
                    vec3 viewDir = vec3(0.0,0.0,1.0);
                    float NdotV = max(dot(normal, viewDir), 0.0);

                    float fresnel = 0.04 + 0.96 * pow(1.0-NdotV, 5.0);

                    vec3 reflectionColor = vec3(0.82,0.91, 1.0);

                    color = mix(
                        color, reflectionColor, fresnel * 0.58
                    );

                    vec3 lightDir = normalize(vec3(-0.45, 0.65, 0.75));
                    vec3 halfDir = normalize(lightDir + viewDir);

                    float specular = pow(
                        max(dot(normal, halfDir), 0.0),
                        96.0
                    );

                    float softSpecular = pow(
                        max(dot(normal, halfDir), 0.0),
                        20.0
                    );

                    color += vec3(1.0) * specular * 0.85;

                    color += vec3(0.35, 0.55, 0.8) * softSpecular * 0.12;

                    float rim = pow(1.0 - NdotV, 2.0);

                    color += vec3(0.28, 0.48, 0.72) * rim * 0.18;

                    gl_FragColor = vec4(color, mask);
                }
            `
        }) 



        const geometry = new THREE.PlaneGeometry(2,2)

        // const material = new THREE.MeshPhysicalMaterial({
        //     color: 0xd9ebff,
        //     transparent: true,
        //     opacity: 0.32,
        //     roughness: 0.08, metalness: 0,
        //     clearcoat: 1,
        //     clearcoatRoughness: 0.05,
        //     depthWrite: false
        // })

        const plane = new THREE.Mesh(geometry, material)

        scene.add(plane)

        let animationId

        let sizeDirection = 0
        let previousTargetRadius = null
        let previousFrameRadius = null

        const sizeDirectionThreshold = 0.1

        let previousMoveX= 0
        let previousMoveY = 0
        let hasPreviousMove = false
        let wasResizing = false
        let lastMovementTime = -Infinity

        sphereResetRef.current = () => {
            targetCenter.set(0.5, 0.5)
            previousCenter.set(0.5,0.5)
            material.uniforms.uCenter.value.set(0.5,0.5)
            material.uniforms.uRadius.value = 0.20

            sizeDirection = 0
            previousTargetRadius = null
            previousFrameRadius = null

            previousMoveX = 0

            previousMoveY = 0
            hasPreviousMove = false 
            wasResizing = false
            lastMovementTime = -Infinity
        }

        const stopDelay = 0.28
        const directionDotThreshold = Math.cos(
            THREE.MathUtils.degToRad(50)
        )

        const resizeDetectionThreshold = 0.015



        function animate() {
            animationId = requestAnimationFrame(animate)
            const hand = handDataRef.current
            let resizing = false

            if (cameraOn) {
                if (hand.detected) {
                    targetCenter.set(hand.x, hand.y)
                    const minPinch = 0.30
                    const maxPinch = 2

                    const pinchAmount = THREE.MathUtils.clamp(
                        (hand.pinchRatio - minPinch) / (maxPinch - minPinch), 0, 1
                    )

                    const targetRadius = THREE.MathUtils.lerp(
                        0.05, 0.5, pinchAmount
                    )


                    if (previousTargetRadius === null) {
                        previousTargetRadius = targetRadius
                    }

                    if (previousFrameRadius === null) {
                        previousFrameRadius = targetRadius
                    } else {
                        resizing = Math.abs(targetRadius - previousFrameRadius) > resizeDetectionThreshold
                        previousFrameRadius = targetRadius
                    }


                    const radiusChange = targetRadius - previousTargetRadius
                    
                    if (Math.abs(radiusChange) >= sizeDirectionThreshold) {
                        const newDirection = radiusChange > 0 ? 1:-1
                        if (
                            sizeDirection !== 0 && newDirection !== sizeDirection
                        ) {
                            soundRef.current?.playTap()
                        }

                        sizeDirection = newDirection
                        previousTargetRadius = targetRadius
                    }

                    const currentRadius = material.uniforms.uRadius.value 
                    material.uniforms.uRadius.value = THREE.MathUtils.lerp(currentRadius, targetRadius, 0.10)
                } else {
                    previousTargetRadius = null
                    previousFrameRadius = null
                    sizeDirection = 0
                }
            }

            material.uniforms.uCenter.value.lerp(targetCenter, 0.10)

            const currentCenter = material.uniforms.uCenter.value
            
            const dx = currentCenter.x - previousCenter.x
            const dy = currentCenter.y - previousCenter.y

            
            const movementDistance = Math.hypot(
                dx, dy
            )

            const movementSpeed = Math.min(
                movementDistance * 90, 1
            )

            let directionChanged = false
            const now = performance.now() / 1000

            if (resizing) {
                hasPreviousMove = false
                wasResizing = true
                lastMovementTime = now
            } else if (movementSpeed > 0.10) {
                const directionX = dx / movementDistance
                const directionY = dy  / movementDistance
            

            if (wasResizing) {
                previousMoveX = directionX
                previousMoveY = directionY
                hasPreviousMove = true
                wasResizing = false
            } else {
                const resumedAfterRest = now - lastMovementTime >= stopDelay
                if (!hasPreviousMove || resumedAfterRest) {
                    directionChanged = true
                } else {
                    const directionDot = previousMoveX * directionX + previousMoveY * directionY
                    if (directionDot < directionDotThreshold) {
                        directionChanged = true
                    }
                }
                if (directionChanged) {
                    previousMoveX = directionX
                    previousMoveY = directionY
                }

                hasPreviousMove = true
            }

            lastMovementTime = now
        }


            
        soundRef.current?.update(
            currentCenter.x, currentCenter.y, movementSpeed, resizing, directionChanged
        )

            previousCenter.copy(currentCenter)
            renderer.render(scene,camera)
        }


        

        animate()


    
        

        function handleResize() {
            const width = container.clientWidth
            const height = container.clientHeight

            renderer.setSize(width, height)

            material.uniforms.uResolution.value.set(width, height)
        }

        window.addEventListener('resize', handleResize)

        return () => {
            cancelAnimationFrame(animationId)
            window.removeEventListener('resize', handleResize)
            window.removeEventListener('pointermove', handleMouseMove)
            renderer.dispose()
            geometry.dispose()
            material.dispose()
            videoTexture.dispose()
            if (container.contains(renderer.domElement)) {
            container.removeChild(renderer.domElement) }
            if (sphereResetRef) {
                sphereResetRef.current = null
            }
        }




    }, [cameraOn, videoref, handDataRef, sphereResetRef])

    return (
        <div ref = {mountRef} className="sphere-layer" />
    )
}

export default Sphere