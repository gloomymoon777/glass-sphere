

import {useEffect, useRef, useState} from 'react'
import {FilesetResolver, HandLandmarker} from '@mediapipe/tasks-vision'

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'

const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

const HAND_CONNECTIONS = [
    [0,1], [1,2], [2,3], [3,4], // thumb
    [0,5], [5,6], [6,7], [7,8], // index finger
    [5, 9], [9,10], [10,11], [11,12], // middle finger
    [9,13], [13,14], [14,15], [15,16], // ring finger
    [13,17], [17,18], [18,19], [19,20], // pinky
    [0,17] // palm base to pinky base
]

function HandTracking({videoref, cameraOn, handDataRef}) {
    const canvasRef = useRef(null)
    const [status, setStatus] = useState('Camera off')
    useEffect(() => {
        if (!cameraOn || !videoref.current) {
            setStatus('Camera off')
            return;
        }

        const video = videoref.current
        const canvas = canvasRef.current
        const ctx = canvas.getContext('2d')

        let handLandmarker = null
        let animationId = null
        let disposed = false
        let lastVideoTime = -1

        let lastStatus = ''

        function updateStatus(newStatus) {
            if (lastStatus !== newStatus) {
                lastStatus = newStatus
                setStatus(newStatus)
            }
        }

        function resizeCanvas() {
            canvas.width = canvas.clientWidth
            canvas.height = canvas.clientHeight
        }

        function mapPoint(landmark) {
            const videoWidth = video.videoWidth
            const videoHeight = video.videoHeight
            const canvasWidth = canvas.width
            const canvasHeight = canvas.height

            const scale = Math.max(
                canvasWidth / videoWidth,
                canvasHeight / videoHeight
            )

            const renderedWidth = videoWidth * scale
            const renderedHeight = videoHeight * scale

            const offsetX = (canvasWidth - renderedWidth) / 2
            const offsetY = (canvasHeight - renderedHeight) / 2

            return {
                x: (1 - landmark.x) * videoWidth * scale + offsetX,
                y: landmark.y * videoHeight * scale + offsetY
            }
        }


        function drawHand(landmarks) {
            const points = landmarks.map(mapPoint)

            ctx.strokeStyle = '#e4edef'
            ctx.lineWidth = 2
            ctx.lineCap = 'round';

            const thumb = points[4];
            const index = points[8];

            ctx.beginPath()
            ctx.moveTo(thumb.x, thumb.y)
            ctx.lineTo(index.x, index.y)
            ctx.stroke()

            ctx.beginPath()

            for (let i = 1; i < 3; i++) {
                ctx.beginPath()
                ctx.arc(points[i*4].x, points[i*4].y, 3, 0, 2*Math.PI)
                ctx.strokeStyle = '#e4edef'
                ctx.fillStyle = "#ffffff"
                ctx.lineWidth = 1
                ctx.fill()
                ctx.stroke()
            }
            

            // for (const [start,end] of HAND_CONNECTIONS) {
            //     const p1 = points[start]
            //     const p2 = points[end]
            //     ctx.beginPath()
            //     ctx.moveTo(p1.x, p1.y)
            //     ctx.lineTo(p2.x, p2.y)
            //     ctx.stroke()
            // }

            // for (const point of points) {
            //     ctx.beginPath()
            //     ctx.arc(point.x, point.y, 5, 0, 2 * Math.PI)
            //     ctx.strokeStyle = '#e4edef'
            //     ctx.fillStyle = "#ffffff"
            //     ctx.lineWidth = 2
            //     ctx.fill()
            //     ctx.stroke()

            // }
        }

        async function initTracker() {
            try {
                updateStatus('Loading hand tracker...')
                const vision = await FilesetResolver.forVisionTasks(WASM_URL)
                
                if (disposed) return

                handLandmarker = await HandLandmarker.createFromOptions(vision, {
                    baseOptions: {
                        modelAssetPath: MODEL_URL, delegate: 'GPU'
                    },
                    runningMode: 'VIDEO',
                    numHands: 1,
                    minHandDetectionConfidence: 0.5,
                    minHandPresenceConfidence: 0.5,
                    minTrackingConfidence: 0.5
                }
            )
            
            if (disposed) {
                handLandmarker.close()
                return
            }


            updateStatus('hold hand up to track! move & pinch to manipulate')

            resizeCanvas()

            function detectHands() {
                if (disposed) return
                animationId= requestAnimationFrame(detectHands)

                if (video.readyState< 2) return
                if (video.currentTime === lastVideoTime) return

                lastVideoTime = video.currentTime

                const result = handLandmarker.detectForVideo(video, performance.now())

                ctx.clearRect(0, 0, canvas.width, canvas.height)

                const landmarks = result.landmarks[0] 

                if (!landmarks) {
                    handDataRef.current.detected = false
                    return
                }

                const thumbTip = landmarks[4]
                const indexTip = landmarks[8]

                const pinchDistance = Math.hypot(
                    thumbTip.x - indexTip.x,
                    thumbTip.y - indexTip.y
                )

                const indexKnuckle = landmarks[5]
                const pinkyKnuckle = landmarks[17]

                const palmWidth = Math.hypot(
                    indexKnuckle.x - pinkyKnuckle.x,
                    indexKnuckle.y - pinkyKnuckle.y
                )

                const pinchRatio = pinchDistance / Math.max(palmWidth, 0.0001)

                const isPinching = pinchRatio < 0.45

                const pinchIndices = [4,8]
                const pinchPoints = pinchIndices.map(index => mapPoint(landmarks[index]))

                const centerX = pinchPoints.reduce(
                    (sum, point) => sum + point.x, 0

                ) / pinchPoints.length 

                const centerY = pinchPoints.reduce(
                    (sum, point) => sum + point.y, 0
                ) / pinchPoints.length

                handDataRef.current = {
                    detected: true,
                    x: centerX / canvas.width,
                    y: 1- centerY / canvas.height,
                    pinchRatio: pinchRatio,
                    isPinching: isPinching
                }

                drawHand(landmarks)
            }

            detectHands()

        } catch (err) {
            console.error("mediapipe error: ", err)
            updateStatus('Error loading hand tracker: ' + err.message)
        }
    
    }
    window.addEventListener('resize', resizeCanvas)
    initTracker()

    return () => {
        disposed = true
        if (animationId !== null) {
            cancelAnimationFrame(animationId)   
        }
        window.removeEventListener('resize', resizeCanvas)
        ctx.clearRect(0,0, canvas.width, canvas.height)

        if (handLandmarker) {
            handLandmarker.close()
        }
    }
    }, [cameraOn, videoref])

    return (
        <div className="hand-tracking-layer"> 
            <canvas ref= {canvasRef} className="hand-tracking-canvas" />
            {cameraOn && (
                <div className = "hand-tracking-status"> {status} </div>
            )}

        </div>
    )

}


export default HandTracking