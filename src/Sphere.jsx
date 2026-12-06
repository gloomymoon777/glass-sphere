

import {useEffect, useRef} from 'react'
import * as THREE from 'three'

function Sphere({videoref, cameraOn}) {
    const mountRef = useRef(null)


    useEffect(() => {
        if (!cameraOn || !videoref.current) return 


        const container = mountRef.current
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

        //webcam video texture
        const videoTexture = new THREE.VideoTexture(video)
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
                uCenter: {value: new THREE.Vector2(0.5, 0.5)}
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

                varying vec2 vUv;

                void main() {
                    //center of sphere
                    vec2 center = uCenter;


                    // Make the sphere circular on any screen
                    vec2 p = vUv - center;

                    float aspect = uResolution.x / uResolution.y;

                    p.x *= aspect;

                    // Sphere radius
                    float radius = 0.28;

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

                    vec3 normal = normalize(vec3(
                        p.x / radius,
                        p.y / radius,
                        z
                    ));

                    vec3 incident = vec3(0.0, 0.0, -1.0);

                    vec3 refracted = refract(incident, normal, 1.0/1.5);

                    float lensStrength = 0.12;

                    vec2 refractedOffset = vec2(
                        refracted.x / aspect,
                        refracted.y
                    ) * lensStrength;

                    vec2 sampleUV = vec2(
                    1.0 - (vUv.x + refractedOffset.x), vUv.y + refractedOffset.y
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

                    // Slight cool glass tint
                    color *= vec3(0.96, 1.02, 1.08);

                    // Add a subtle bright rim
                    float rim = pow(r, 8.0);

                    color += vec3(0.25, 0.4, 0.65) * rim * 0.3;

                    // Add a soft reflection
                    vec2 highlightPosition = vec2(-0.10, 0.15);

                    float highlight = exp(
                        -dot(
                            p - highlightPosition,
                            p - highlightPosition
                        ) * 90.0
                    );

                    color += vec3(1.0) * highlight * 0.2;

                    // Final sphere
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


        const targetCenter = new THREE.Vector2(0.5, 0.5)

        let animationid

        function handleMouseMove(event) {
            const rect = renderer.domElement.getBoundingClientRect()
            const x = (event.clientX - rect.left) / rect.width
            const y = 1 - (event.clientY - rect.top) / rect.height

            targetCenter.set(
                THREE.MathUtils.clamp(x, 0.0, 1.0),
                THREE.MathUtils.clamp(y, 0.0, 1.0)
            )
        }

        window.addEventListener('mousemove', handleMouseMove)


        function animate() {
            animationid = requestAnimationFrame(animate)
            material.uniforms.uCenter.value.lerp(targetCenter, 0.12)
            renderer.render(scene, camera)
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
            cancelAnimationFrame(animationid)
            window.removeEventListener('resize', handleResize)
            renderer.dispose()
            geometry.dispose()
            material.dispose()
            if (container.contains(renderer.domElement)) {
            container.removeChild(renderer.domElement) }
            window.removeEventListener('mousemove', handleMouseMove)
        }




    }, [cameraOn, videoref])

    return (
        <div ref = {mountRef} className="sphere-layer" />
    )
}

export default Sphere