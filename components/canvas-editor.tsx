"use client"

import type React from "react"
import { useRef, useEffect, useState, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import {
  Type,
  ImageIcon,
  Trash2,
  Download,
  ZoomIn,
  ZoomOut,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Copy,
  Layers,
  ChevronUp,
  ChevronDown,
  RotateCcw,
  Grid3X3,
  Maximize,
  Info,
  ChevronRight,
  Check,
  X,
} from "lucide-react"

// A4 Landscape dimensions at 300 DPI
const DPI = 300
const MM_TO_PX = DPI / 25.4

// Page dimensions in pixels at 300 DPI
const PAGE_WIDTH_PX = Math.round(297 * MM_TO_PX) // 3508px
const PAGE_HEIGHT_PX = Math.round(210 * MM_TO_PX) // 2480px

// Header and Footer dimensions in pixels at 300 DPI
const HEADER_HEIGHT_PX = Math.round(32 * MM_TO_PX) // 378px
const FOOTER_HEIGHT_PX = Math.round(18 * MM_TO_PX) // 213px

// Content area
const MARGIN_PX = Math.round(12 * MM_TO_PX) // 142px
const GAP_PX = Math.round(6 * MM_TO_PX) // 71px

interface CanvasElement {
  id: string
  type: "image" | "text"
  x: number
  y: number
  width: number
  height: number
  rotation: number
  content: string | HTMLImageElement
  fontSize?: number
  fontFamily?: string
  color?: string
  textAlign?: "left" | "center" | "right"
  originalWidth?: number
  originalHeight?: number
}

interface EditorState {
  headerElements: CanvasElement[]
  footerElements: CanvasElement[]
  headerBgColor: string
  footerBgColor: string
  selectedElement: string | null
  activeZone: "header" | "footer"
}

type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | null

export default function CanvasEditor() {
  const headerCanvasRef = useRef<HTMLCanvasElement>(null)
  const footerCanvasRef = useRef<HTMLCanvasElement>(null)
  const previewCanvasRef = useRef<HTMLCanvasElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const [state, setState] = useState<EditorState>({
    headerElements: [],
    footerElements: [],
    headerBgColor: "#ffffff",
    footerBgColor: "#ffffff",
    selectedElement: null,
    activeZone: "header",
  })

  const [zoom, setZoom] = useState(0.35)
  const [showGrid, setShowGrid] = useState(true)
  const [isDragging, setIsDragging] = useState(false)
  const [isResizing, setIsResizing] = useState(false)
  const [resizeHandle, setResizeHandle] = useState<ResizeHandle>(null)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [elementStart, setElementStart] = useState({ x: 0, y: 0, width: 0, height: 0 })
  const [textInput, setTextInput] = useState("")
  const [selectedFontSize, setSelectedFontSize] = useState(72)
  const [selectedFontFamily, setSelectedFontFamily] = useState("Inter")
  const [selectedTextColor, setSelectedTextColor] = useState("#000000")
  const [showGuide, setShowGuide] = useState(false)
  const [editingTextId, setEditingTextId] = useState<string | null>(null)
  const [editingTextValue, setEditingTextValue] = useState("")
  const textInputRef = useRef<HTMLTextAreaElement>(null)

  const currentElements = state.activeZone === "header" ? state.headerElements : state.footerElements
  const currentBgColor = state.activeZone === "header" ? state.headerBgColor : state.footerBgColor
  const zoneHeight = state.activeZone === "header" ? HEADER_HEIGHT_PX : FOOTER_HEIGHT_PX

  const getSelectedElement = useCallback(() => {
    return currentElements.find((el) => el.id === state.selectedElement) || null
  }, [currentElements, state.selectedElement])

  // Draw the editing canvas
  const drawEditCanvas = useCallback(() => {
    const canvas = state.activeZone === "header" ? headerCanvasRef.current : footerCanvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const bgColor = state.activeZone === "header" ? state.headerBgColor : state.footerBgColor
    const elements = state.activeZone === "header" ? state.headerElements : state.footerElements
    const height = state.activeZone === "header" ? HEADER_HEIGHT_PX : FOOTER_HEIGHT_PX

    // Clear and draw background
    ctx.fillStyle = bgColor
    ctx.fillRect(0, 0, PAGE_WIDTH_PX, height)

    // Draw grid if enabled
    if (showGrid) {
      ctx.strokeStyle = "rgba(0, 0, 0, 0.1)"
      ctx.lineWidth = 1

      // Vertical center line
      ctx.beginPath()
      ctx.setLineDash([10, 10])
      ctx.moveTo(PAGE_WIDTH_PX / 2, 0)
      ctx.lineTo(PAGE_WIDTH_PX / 2, height)
      ctx.stroke()

      // Horizontal center line
      ctx.beginPath()
      ctx.moveTo(0, height / 2)
      ctx.lineTo(PAGE_WIDTH_PX, height / 2)
      ctx.stroke()

      // Margin guides
      ctx.strokeStyle = "rgba(59, 130, 246, 0.3)"
      ctx.beginPath()
      ctx.moveTo(MARGIN_PX, 0)
      ctx.lineTo(MARGIN_PX, height)
      ctx.moveTo(PAGE_WIDTH_PX - MARGIN_PX, 0)
      ctx.lineTo(PAGE_WIDTH_PX - MARGIN_PX, height)
      ctx.stroke()

      ctx.setLineDash([])
    }

    // Draw elements
    elements.forEach((element) => {
      ctx.save()

      // Apply rotation
      const centerX = element.x + element.width / 2
      const centerY = element.y + element.height / 2
      ctx.translate(centerX, centerY)
      ctx.rotate((element.rotation * Math.PI) / 180)
      ctx.translate(-centerX, -centerY)

      if (element.type === "image" && element.content instanceof HTMLImageElement) {
        ctx.drawImage(element.content, element.x, element.y, element.width, element.height)
      } else if (element.type === "text" && typeof element.content === "string") {
        const fontSize = element.fontSize || 72
        ctx.font = `${fontSize}px ${element.fontFamily || "Inter"}`
        ctx.fillStyle = element.color || "#000000"
        ctx.textAlign = element.textAlign || "center"
        ctx.textBaseline = "top"

        const textX =
          element.textAlign === "left"
            ? element.x
            : element.textAlign === "right"
              ? element.x + element.width
              : element.x + element.width / 2

        // Handle multi-line text
        const lines = element.content.split("\n")
        const lineHeight = fontSize * 1.3
        const totalTextHeight = lines.length * lineHeight
        const startY = element.y + (element.height - totalTextHeight) / 2

        lines.forEach((line, index) => {
          ctx.fillText(line, textX, startY + index * lineHeight)
        })
      }

      ctx.restore()

      // Draw selection box
      if (element.id === state.selectedElement) {
        ctx.strokeStyle = "#3b82f6"
        ctx.lineWidth = 3
        ctx.setLineDash([])
        ctx.strokeRect(element.x - 2, element.y - 2, element.width + 4, element.height + 4)

        // Draw resize handles
        const handleSize = 12
        const handles = [
          { x: element.x - handleSize / 2, y: element.y - handleSize / 2 },
          { x: element.x + element.width / 2 - handleSize / 2, y: element.y - handleSize / 2 },
          { x: element.x + element.width - handleSize / 2, y: element.y - handleSize / 2 },
          { x: element.x + element.width - handleSize / 2, y: element.y + element.height / 2 - handleSize / 2 },
          { x: element.x + element.width - handleSize / 2, y: element.y + element.height - handleSize / 2 },
          { x: element.x + element.width / 2 - handleSize / 2, y: element.y + element.height - handleSize / 2 },
          { x: element.x - handleSize / 2, y: element.y + element.height - handleSize / 2 },
          { x: element.x - handleSize / 2, y: element.y + element.height / 2 - handleSize / 2 },
        ]

        ctx.fillStyle = "#ffffff"
        ctx.strokeStyle = "#3b82f6"
        ctx.lineWidth = 2
        handles.forEach((handle) => {
          ctx.fillRect(handle.x, handle.y, handleSize, handleSize)
          ctx.strokeRect(handle.x, handle.y, handleSize, handleSize)
        })
      }
    })
  }, [state, showGrid])

  // Draw the full page preview
  const drawPreview = useCallback(() => {
    const canvas = previewCanvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    // Clear canvas
    ctx.fillStyle = "#f3f4f6"
    ctx.fillRect(0, 0, PAGE_WIDTH_PX, PAGE_HEIGHT_PX)

    // Draw page background
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(0, 0, PAGE_WIDTH_PX, PAGE_HEIGHT_PX)

    // Draw header area
    ctx.fillStyle = state.headerBgColor
    ctx.fillRect(0, 0, PAGE_WIDTH_PX, HEADER_HEIGHT_PX)

    // Draw header elements
    state.headerElements.forEach((element) => {
      ctx.save()
      const centerX = element.x + element.width / 2
      const centerY = element.y + element.height / 2
      ctx.translate(centerX, centerY)
      ctx.rotate((element.rotation * Math.PI) / 180)
      ctx.translate(-centerX, -centerY)

      if (element.type === "image" && element.content instanceof HTMLImageElement) {
        ctx.drawImage(element.content, element.x, element.y, element.width, element.height)
      } else if (element.type === "text" && typeof element.content === "string") {
        const fontSize = element.fontSize || 72
        ctx.font = `${fontSize}px ${element.fontFamily || "Inter"}`
        ctx.fillStyle = element.color || "#000000"
        ctx.textAlign = element.textAlign || "center"
        ctx.textBaseline = "top"
        const textX =
          element.textAlign === "left"
            ? element.x
            : element.textAlign === "right"
              ? element.x + element.width
              : element.x + element.width / 2
        const lines = element.content.split("\n")
        const lineHeight = fontSize * 1.3
        const totalTextHeight = lines.length * lineHeight
        const startY = element.y + (element.height - totalTextHeight) / 2
        lines.forEach((line, index) => {
          ctx.fillText(line, textX, startY + index * lineHeight)
        })
      }
      ctx.restore()
    })

    // Draw content area outline
    ctx.strokeStyle = "rgba(0, 0, 0, 0.1)"
    ctx.lineWidth = 2
    ctx.setLineDash([10, 10])
    ctx.strokeRect(MARGIN_PX, HEADER_HEIGHT_PX + GAP_PX, PAGE_WIDTH_PX - 2 * MARGIN_PX, PAGE_HEIGHT_PX - HEADER_HEIGHT_PX - FOOTER_HEIGHT_PX - 2 * GAP_PX)
    ctx.setLineDash([])

    // Draw content area label
    ctx.fillStyle = "rgba(0, 0, 0, 0.3)"
    ctx.font = "48px Inter"
    ctx.textAlign = "center"
    ctx.fillText("Content Area (273 × 148 mm)", PAGE_WIDTH_PX / 2, PAGE_HEIGHT_PX / 2)

    // Draw footer area
    ctx.fillStyle = state.footerBgColor
    ctx.fillRect(0, PAGE_HEIGHT_PX - FOOTER_HEIGHT_PX, PAGE_WIDTH_PX, FOOTER_HEIGHT_PX)

    // Draw footer elements
    state.footerElements.forEach((element) => {
      ctx.save()
      const centerX = element.x + element.width / 2
      const centerY = PAGE_HEIGHT_PX - FOOTER_HEIGHT_PX + element.y + element.height / 2
      ctx.translate(centerX, centerY)
      ctx.rotate((element.rotation * Math.PI) / 180)
      ctx.translate(-centerX, -centerY)

      if (element.type === "image" && element.content instanceof HTMLImageElement) {
        ctx.drawImage(element.content, element.x, PAGE_HEIGHT_PX - FOOTER_HEIGHT_PX + element.y, element.width, element.height)
      } else if (element.type === "text" && typeof element.content === "string") {
        const fontSize = element.fontSize || 72
        ctx.font = `${fontSize}px ${element.fontFamily || "Inter"}`
        ctx.fillStyle = element.color || "#000000"
        ctx.textAlign = element.textAlign || "center"
        ctx.textBaseline = "top"
        const textX =
          element.textAlign === "left"
            ? element.x
            : element.textAlign === "right"
              ? element.x + element.width
              : element.x + element.width / 2
        const lines = element.content.split("\n")
        const lineHeight = fontSize * 1.3
        const totalTextHeight = lines.length * lineHeight
        const startY = PAGE_HEIGHT_PX - FOOTER_HEIGHT_PX + element.y + (element.height - totalTextHeight) / 2
        lines.forEach((line, index) => {
          ctx.fillText(line, textX, startY + index * lineHeight)
        })
      }
      ctx.restore()
    })

    // Draw zone indicators
    ctx.strokeStyle = state.activeZone === "header" ? "#3b82f6" : "rgba(0,0,0,0.2)"
    ctx.lineWidth = state.activeZone === "header" ? 6 : 2
    ctx.strokeRect(0, 0, PAGE_WIDTH_PX, HEADER_HEIGHT_PX)

    ctx.strokeStyle = state.activeZone === "footer" ? "#3b82f6" : "rgba(0,0,0,0.2)"
    ctx.lineWidth = state.activeZone === "footer" ? 6 : 2
    ctx.strokeRect(0, PAGE_HEIGHT_PX - FOOTER_HEIGHT_PX, PAGE_WIDTH_PX, FOOTER_HEIGHT_PX)
  }, [state])

  // Redraw canvases when state changes
  useEffect(() => {
    // Use requestAnimationFrame for smooth rendering
    const frameId = requestAnimationFrame(() => {
      drawEditCanvas()
      drawPreview()
    })
    return () => cancelAnimationFrame(frameId)
  }, [drawEditCanvas, drawPreview])

  const getCanvasCoordsFromPoint = (clientX: number, clientY: number, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    }
  }

  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    return getCanvasCoordsFromPoint(e.clientX, e.clientY, e.currentTarget)
  }

  const getResizeHandle = (element: CanvasElement, x: number, y: number): ResizeHandle => {
    const handleSize = 20
    const handles: { handle: ResizeHandle; x: number; y: number }[] = [
      { handle: "nw", x: element.x, y: element.y },
      { handle: "n", x: element.x + element.width / 2, y: element.y },
      { handle: "ne", x: element.x + element.width, y: element.y },
      { handle: "e", x: element.x + element.width, y: element.y + element.height / 2 },
      { handle: "se", x: element.x + element.width, y: element.y + element.height },
      { handle: "s", x: element.x + element.width / 2, y: element.y + element.height },
      { handle: "sw", x: element.x, y: element.y + element.height },
      { handle: "w", x: element.x, y: element.y + element.height / 2 },
    ]

    for (const h of handles) {
      if (Math.abs(x - h.x) < handleSize && Math.abs(y - h.y) < handleSize) {
        return h.handle
      }
    }
    return null
  }

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getCanvasCoords(e)
    const elements = currentElements

    // Check if clicking on resize handle of selected element
    const selected = getSelectedElement()
    if (selected) {
      const handle = getResizeHandle(selected, coords.x, coords.y)
      if (handle) {
        setIsResizing(true)
        setResizeHandle(handle)
        setDragStart(coords)
        setElementStart({
          x: selected.x,
          y: selected.y,
          width: selected.width,
          height: selected.height,
        })
        return
      }
    }

    // Check if clicking on an element
    for (let i = elements.length - 1; i >= 0; i--) {
      const el = elements[i]
      if (coords.x >= el.x && coords.x <= el.x + el.width && coords.y >= el.y && coords.y <= el.y + el.height) {
        setState((prev) => ({ ...prev, selectedElement: el.id }))
        setIsDragging(true)
        setDragStart(coords)
        setElementStart({ x: el.x, y: el.y, width: el.width, height: el.height })
        return
      }
    }

    // If we were editing text, finish it
    if (editingTextId) {
      finishTextEdit()
    }

    // Clicked on empty space
    setState((prev) => ({ ...prev, selectedElement: null }))
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getCanvasCoords(e)
    const selected = getSelectedElement()

    if (isResizing && selected && resizeHandle) {
      const dx = coords.x - dragStart.x
      const dy = coords.y - dragStart.y

      let newX = elementStart.x
      let newY = elementStart.y
      let newWidth = elementStart.width
      let newHeight = elementStart.height

      const aspectRatio = elementStart.width / elementStart.height
      // For images, always preserve aspect ratio unless Shift is held
      const preserveRatio = selected.type === "image" ? !e.shiftKey : e.shiftKey

      switch (resizeHandle) {
        case "se":
          newWidth = Math.max(50, elementStart.width + dx)
          if (preserveRatio) {
            newHeight = newWidth / aspectRatio
          } else {
            newHeight = Math.max(50, elementStart.height + dy)
          }
          break
        case "e":
          newWidth = Math.max(50, elementStart.width + dx)
          if (preserveRatio) {
            newHeight = newWidth / aspectRatio
          }
          break
        case "s":
          newHeight = Math.max(50, elementStart.height + dy)
          if (preserveRatio) {
            newWidth = newHeight * aspectRatio
          }
          break
        case "sw":
          newWidth = Math.max(50, elementStart.width - dx)
          newX = elementStart.x + (elementStart.width - newWidth)
          if (preserveRatio) {
            newHeight = newWidth / aspectRatio
          } else {
            newHeight = Math.max(50, elementStart.height + dy)
          }
          break
        case "w":
          newWidth = Math.max(50, elementStart.width - dx)
          newX = elementStart.x + (elementStart.width - newWidth)
          if (preserveRatio) {
            newHeight = newWidth / aspectRatio
          }
          break
        case "nw":
          newWidth = Math.max(50, elementStart.width - dx)
          if (preserveRatio) {
            newHeight = newWidth / aspectRatio
          } else {
            newHeight = Math.max(50, elementStart.height - dy)
          }
          newX = elementStart.x + (elementStart.width - newWidth)
          newY = elementStart.y + (elementStart.height - newHeight)
          break
        case "n":
          newHeight = Math.max(50, elementStart.height - dy)
          if (preserveRatio) {
            newWidth = newHeight * aspectRatio
          }
          newY = elementStart.y + (elementStart.height - newHeight)
          break
        case "ne":
          newWidth = Math.max(50, elementStart.width + dx)
          if (preserveRatio) {
            newHeight = newWidth / aspectRatio
          } else {
            newHeight = Math.max(50, elementStart.height - dy)
          }
          newY = elementStart.y + (elementStart.height - newHeight)
          break
      }

      updateElement(selected.id, { x: newX, y: newY, width: newWidth, height: newHeight })
    } else if (isDragging && selected) {
      const dx = coords.x - dragStart.x
      const dy = coords.y - dragStart.y

      let newX = elementStart.x + dx
      let newY = elementStart.y + dy

      // Snap to center
      const centerX = PAGE_WIDTH_PX / 2
      const elementCenterX = newX + selected.width / 2
      if (Math.abs(elementCenterX - centerX) < 20) {
        newX = centerX - selected.width / 2
      }

      // Snap to margins
      if (Math.abs(newX - MARGIN_PX) < 20) {
        newX = MARGIN_PX
      }
      if (Math.abs(newX + selected.width - (PAGE_WIDTH_PX - MARGIN_PX)) < 20) {
        newX = PAGE_WIDTH_PX - MARGIN_PX - selected.width
      }

      // Images can extend beyond the export frame so the visible canvas acts
      // like a crop window. Text remains bounded to the printable area.
      if (selected.type !== "image") {
        newX = Math.max(0, Math.min(PAGE_WIDTH_PX - selected.width, newX))
        newY = Math.max(0, Math.min(zoneHeight - selected.height, newY))
      }

      updateElement(selected.id, { x: newX, y: newY })
    }
  }

  const handleMouseUp = () => {
    setIsDragging(false)
    setIsResizing(false)
    setResizeHandle(null)
  }

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getCanvasCoords(e)
    const elements = currentElements

    // Check if double-clicking on a text element
    for (let i = elements.length - 1; i >= 0; i--) {
      const el = elements[i]
      if (el.type === "text" && coords.x >= el.x && coords.x <= el.x + el.width && coords.y >= el.y && coords.y <= el.y + el.height) {
        startTextEdit(el)
        return
      }
    }
  }

  const updateElement = useCallback((id: string, updates: Partial<CanvasElement>) => {
    setState((prev) => {
      const key = prev.activeZone === "header" ? "headerElements" : "footerElements"
      return {
        ...prev,
        [key]: prev[key].map((el) => (el.id === id ? { ...el, ...updates } : el)),
      }
    })
  }, [])

  useEffect(() => {
    if (!isDragging && !isResizing) return

    const handleWindowMouseMove = (e: MouseEvent) => {
      const canvas = state.activeZone === "header" ? headerCanvasRef.current : footerCanvasRef.current
      if (!canvas) return

      const coords = getCanvasCoordsFromPoint(e.clientX, e.clientY, canvas)
      const selected = getSelectedElement()
      if (!selected) return

      if (isResizing && resizeHandle) {
        const dx = coords.x - dragStart.x
        const dy = coords.y - dragStart.y

        let newX = elementStart.x
        let newY = elementStart.y
        let newWidth = elementStart.width
        let newHeight = elementStart.height

        const aspectRatio = elementStart.width / elementStart.height
        const preserveRatio = selected.type === "image" ? !e.shiftKey : e.shiftKey

        switch (resizeHandle) {
          case "se":
            newWidth = Math.max(50, elementStart.width + dx)
            if (preserveRatio) {
              newHeight = newWidth / aspectRatio
            } else {
              newHeight = Math.max(50, elementStart.height + dy)
            }
            break
          case "e":
            newWidth = Math.max(50, elementStart.width + dx)
            if (preserveRatio) {
              newHeight = newWidth / aspectRatio
            }
            break
          case "s":
            newHeight = Math.max(50, elementStart.height + dy)
            if (preserveRatio) {
              newWidth = newHeight * aspectRatio
            }
            break
          case "sw":
            newWidth = Math.max(50, elementStart.width - dx)
            newX = elementStart.x + (elementStart.width - newWidth)
            if (preserveRatio) {
              newHeight = newWidth / aspectRatio
            } else {
              newHeight = Math.max(50, elementStart.height + dy)
            }
            break
          case "w":
            newWidth = Math.max(50, elementStart.width - dx)
            newX = elementStart.x + (elementStart.width - newWidth)
            if (preserveRatio) {
              newHeight = newWidth / aspectRatio
            }
            break
          case "nw":
            newWidth = Math.max(50, elementStart.width - dx)
            if (preserveRatio) {
              newHeight = newWidth / aspectRatio
            } else {
              newHeight = Math.max(50, elementStart.height - dy)
            }
            newX = elementStart.x + (elementStart.width - newWidth)
            newY = elementStart.y + (elementStart.height - newHeight)
            break
          case "n":
            newHeight = Math.max(50, elementStart.height - dy)
            if (preserveRatio) {
              newWidth = newHeight * aspectRatio
            }
            newY = elementStart.y + (elementStart.height - newHeight)
            break
          case "ne":
            newWidth = Math.max(50, elementStart.width + dx)
            if (preserveRatio) {
              newHeight = newWidth / aspectRatio
            } else {
              newHeight = Math.max(50, elementStart.height - dy)
            }
            newY = elementStart.y + (elementStart.height - newHeight)
            break
        }

        updateElement(selected.id, { x: newX, y: newY, width: newWidth, height: newHeight })
      } else if (isDragging) {
        const dx = coords.x - dragStart.x
        const dy = coords.y - dragStart.y

        let newX = elementStart.x + dx
        let newY = elementStart.y + dy

        const centerX = PAGE_WIDTH_PX / 2
        const elementCenterX = newX + selected.width / 2
        if (Math.abs(elementCenterX - centerX) < 20) {
          newX = centerX - selected.width / 2
        }

        if (Math.abs(newX - MARGIN_PX) < 20) {
          newX = MARGIN_PX
        }
        if (Math.abs(newX + selected.width - (PAGE_WIDTH_PX - MARGIN_PX)) < 20) {
          newX = PAGE_WIDTH_PX - MARGIN_PX - selected.width
        }

        if (selected.type !== "image") {
          newX = Math.max(0, Math.min(PAGE_WIDTH_PX - selected.width, newX))
          newY = Math.max(0, Math.min(zoneHeight - selected.height, newY))
        }

        updateElement(selected.id, { x: newX, y: newY })
      }
    }

    const handleWindowMouseUp = () => {
      setIsDragging(false)
      setIsResizing(false)
      setResizeHandle(null)
    }

    window.addEventListener("mousemove", handleWindowMouseMove)
    window.addEventListener("mouseup", handleWindowMouseUp)

    return () => {
      window.removeEventListener("mousemove", handleWindowMouseMove)
      window.removeEventListener("mouseup", handleWindowMouseUp)
    }
  }, [dragStart, elementStart, getSelectedElement, isDragging, isResizing, resizeHandle, state.activeZone, updateElement, zoneHeight])

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (event) => {
      const img = new Image()
      img.onload = () => {
        // Scale image to fit within the zone while maintaining aspect ratio
        const maxWidth = PAGE_WIDTH_PX * 0.5
        const maxHeight = zoneHeight * 0.8
        let width = img.width
        let height = img.height

        if (width > maxWidth) {
          height = (maxWidth / width) * height
          width = maxWidth
        }
        if (height > maxHeight) {
          width = (maxHeight / height) * width
          height = maxHeight
        }

        const newElement: CanvasElement = {
          id: `img-${Date.now()}`,
          type: "image",
          x: (PAGE_WIDTH_PX - width) / 2,
          y: (zoneHeight - height) / 2,
          width,
          height,
          rotation: 0,
          content: img,
          originalWidth: img.width,
          originalHeight: img.height,
        }

        setState((prev) => {
          const key = prev.activeZone === "header" ? "headerElements" : "footerElements"
          return {
            ...prev,
            [key]: [...prev[key], newElement],
            selectedElement: newElement.id,
          }
        })
      }
      img.src = event.target?.result as string
    }
    reader.readAsDataURL(file)

    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const addText = () => {
    if (!textInput.trim()) return

    // Measure text
    const canvas = document.createElement("canvas")
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    ctx.font = `${selectedFontSize}px ${selectedFontFamily}`
    const metrics = ctx.measureText(textInput)
    const width = metrics.width + 40
    const height = selectedFontSize * 1.5

    const newElement: CanvasElement = {
      id: `text-${Date.now()}`,
      type: "text",
      x: (PAGE_WIDTH_PX - width) / 2,
      y: (zoneHeight - height) / 2,
      width,
      height,
      rotation: 0,
      content: textInput,
      fontSize: selectedFontSize,
      fontFamily: selectedFontFamily,
      color: selectedTextColor,
      textAlign: "center",
    }

    setState((prev) => {
      const key = prev.activeZone === "header" ? "headerElements" : "footerElements"
      return {
        ...prev,
        [key]: [...prev[key], newElement],
        selectedElement: newElement.id,
      }
    })

    setTextInput("")
  }

  const deleteSelected = useCallback(() => {
    if (!state.selectedElement) return

    setState((prev) => {
      const key = prev.activeZone === "header" ? "headerElements" : "footerElements"
      return {
        ...prev,
        [key]: prev[key].filter((el) => el.id !== prev.selectedElement),
        selectedElement: null,
      }
    })
  }, [state.selectedElement, state.activeZone])

  const duplicateSelected = () => {
    const selected = getSelectedElement()
    if (!selected) return

    const newElement: CanvasElement = {
      ...selected,
      id: `${selected.type}-${Date.now()}`,
      x: selected.x + 50,
      y: selected.y + 50,
      content: selected.content,
    }

    setState((prev) => {
      const key = prev.activeZone === "header" ? "headerElements" : "footerElements"
      return {
        ...prev,
        [key]: [...prev[key], newElement],
        selectedElement: newElement.id,
      }
    })
  }

  const moveLayer = (direction: "up" | "down") => {
    const selected = getSelectedElement()
    if (!selected) return

    setState((prev) => {
      const key = prev.activeZone === "header" ? "headerElements" : "footerElements"
      const elements = [...prev[key]]
      const index = elements.findIndex((el) => el.id === selected.id)

      if (direction === "up" && index < elements.length - 1) {
        ;[elements[index], elements[index + 1]] = [elements[index + 1], elements[index]]
      } else if (direction === "down" && index > 0) {
        ;[elements[index], elements[index - 1]] = [elements[index - 1], elements[index]]
      }

      return { ...prev, [key]: elements }
    })
  }

  const centerElement = (axis: "horizontal" | "vertical" | "both") => {
    const selected = getSelectedElement()
    if (!selected) return

    const updates: Partial<CanvasElement> = {}
    if (axis === "horizontal" || axis === "both") {
      updates.x = (PAGE_WIDTH_PX - selected.width) / 2
    }
    if (axis === "vertical" || axis === "both") {
      updates.y = (zoneHeight - selected.height) / 2
    }
    updateElement(selected.id, updates)
  }

  const setTextAlignment = (align: "left" | "center" | "right") => {
    const selected = getSelectedElement()
    if (!selected || selected.type !== "text") return
    updateElement(selected.id, { textAlign: align })
  }

  const fitToZone = () => {
    const selected = getSelectedElement()
    if (!selected || selected.type !== "image") return

    // Fit image to fill the entire zone width
    const aspectRatio = selected.originalWidth! / selected.originalHeight!
    let newWidth = PAGE_WIDTH_PX
    let newHeight = newWidth / aspectRatio

    // If height is more than zone, fit to height instead
    if (newHeight > zoneHeight) {
      newHeight = zoneHeight
      newWidth = newHeight * aspectRatio
    }

    updateElement(selected.id, {
      x: (PAGE_WIDTH_PX - newWidth) / 2,
      y: (zoneHeight - newHeight) / 2,
      width: newWidth,
      height: newHeight,
    })
  }

  const stretchToFill = () => {
    const selected = getSelectedElement()
    if (!selected || selected.type !== "image") return

    updateElement(selected.id, {
      x: 0,
      y: 0,
      width: PAGE_WIDTH_PX,
      height: zoneHeight,
    })
  }

  const clearCurrentZone = () => {
    if (!confirm(`Clear all elements from the ${state.activeZone}?`)) return
    setState((prev) => {
      const key = prev.activeZone === "header" ? "headerElements" : "footerElements"
      return {
        ...prev,
        [key]: [],
        selectedElement: null,
      }
    })
  }

  // Start editing text inline
  const startTextEdit = (element: CanvasElement) => {
    if (element.type !== "text") return
    setEditingTextId(element.id)
    setEditingTextValue(element.content as string)
    // Focus textarea after state update
    setTimeout(() => textInputRef.current?.focus(), 0)
  }

  // Finish editing text
  const finishTextEdit = useCallback(() => {
    if (!editingTextId) return

    const element = currentElements.find((el) => el.id === editingTextId)
    if (element && editingTextValue.trim()) {
      // Measure new text size
      const canvas = document.createElement("canvas")
      const ctx = canvas.getContext("2d")
      if (ctx) {
        ctx.font = `${element.fontSize || 72}px ${element.fontFamily || "Inter"}`
        const lines = editingTextValue.split("\n")
        const maxWidth = Math.max(...lines.map((line) => ctx.measureText(line).width)) + 40
        const lineHeight = (element.fontSize || 72) * 1.3
        const totalHeight = lines.length * lineHeight + 20

        updateElement(editingTextId, {
          content: editingTextValue,
          width: maxWidth,
          height: totalHeight,
        })
      }
    }

    setEditingTextId(null)
    setEditingTextValue("")
  }, [editingTextId, editingTextValue, currentElements, updateElement])

  // Cancel text editing
  const cancelTextEdit = useCallback(() => {
    setEditingTextId(null)
    setEditingTextValue("")
  }, [])

  const exportZone = async (zone: "header" | "footer") => {
    const canvas = document.createElement("canvas")
    const width = PAGE_WIDTH_PX
    const height = zone === "header" ? HEADER_HEIGHT_PX : FOOTER_HEIGHT_PX

    canvas.width = width
    canvas.height = height

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    // Set high quality rendering
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = "high"

    // Draw background
    ctx.fillStyle = zone === "header" ? state.headerBgColor : state.footerBgColor
    ctx.fillRect(0, 0, width, height)

    // Draw elements in order (first element is bottom layer)
    const elements = zone === "header" ? state.headerElements : state.footerElements
    for (const element of elements) {
      ctx.save()
      const centerX = element.x + element.width / 2
      const centerY = element.y + element.height / 2
      ctx.translate(centerX, centerY)
      ctx.rotate((element.rotation * Math.PI) / 180)
      ctx.translate(-centerX, -centerY)

      if (element.type === "image" && element.content instanceof HTMLImageElement) {
        ctx.drawImage(element.content, element.x, element.y, element.width, element.height)
      } else if (element.type === "text" && typeof element.content === "string") {
        const fontSize = element.fontSize || 72
        ctx.font = `${fontSize}px ${element.fontFamily || "Inter"}`
        ctx.fillStyle = element.color || "#000000"
        ctx.textAlign = element.textAlign || "center"
        ctx.textBaseline = "top"
        const textX =
          element.textAlign === "left"
            ? element.x
            : element.textAlign === "right"
              ? element.x + element.width
              : element.x + element.width / 2
        const lines = element.content.split("\n")
        const lineHeight = fontSize * 1.3
        const totalTextHeight = lines.length * lineHeight
        const startY = element.y + (element.height - totalTextHeight) / 2
        lines.forEach((line, index) => {
          ctx.fillText(line, textX, startY + index * lineHeight)
        })
      }
      ctx.restore()
    }

    // Export as high-quality JPEG (quality = 1.0 = 100%)
    const link = document.createElement("a")
    const timestamp = new Date().toISOString().slice(0, 10)
    link.download = `event-${zone}-${timestamp}.jpg`
    link.href = canvas.toDataURL("image/jpeg", 1.0)
    link.click()
  }

  // Keyboard shortcuts - use a stable callback approach
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Allow typing in inputs and textareas
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        // But handle Escape to close text editing
        if (e.key === "Escape") {
          cancelTextEdit()
        }
        return
      }

      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault()
        deleteSelected()
      }

      if (e.key === "Escape") {
        cancelTextEdit()
        setState((prev) => ({ ...prev, selectedElement: null }))
      }

      if (e.ctrlKey || e.metaKey) {
        if (e.key === "d") {
          e.preventDefault()
          duplicateSelected()
        }
      }

      // Arrow keys for nudging
      const selected = getSelectedElement()
      if (selected && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault()
        const step = e.shiftKey ? 20 : 5
        const updates: Partial<CanvasElement> = {}

        switch (e.key) {
          case "ArrowUp":
            updates.y = Math.max(0, selected.y - step)
            break
          case "ArrowDown":
            updates.y = Math.min(zoneHeight - selected.height, selected.y + step)
            break
          case "ArrowLeft":
            updates.x = Math.max(0, selected.x - step)
            break
          case "ArrowRight":
            updates.x = Math.min(PAGE_WIDTH_PX - selected.width, selected.x + step)
            break
        }
        updateElement(selected.id, updates)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [deleteSelected, getSelectedElement, zoneHeight, cancelTextEdit, updateElement])

  const selectedEl = getSelectedElement()

  return (
    <div className="flex flex-col h-screen bg-gray-50" ref={containerRef}>
      {/* Header Toolbar */}
      <div className="bg-white border-b px-4 py-3 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold text-gray-900">Event Header & Footer Designer</h1>
          <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">A4 Landscape • 300 DPI</span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowGrid(!showGrid)} className={showGrid ? "bg-blue-50" : ""}>
            <Grid3X3 className="w-4 h-4 mr-1" />
            Grid
          </Button>
          <div className="flex items-center gap-1 border rounded-md p-1">
            <Button variant="ghost" size="sm" onClick={() => setZoom(Math.max(0.15, zoom - 0.05))} title="Zoom Out">
              <ZoomOut className="w-4 h-4" />
            </Button>
            <span className="text-xs w-12 text-center">{Math.round(zoom * 100)}%</span>
            <Button variant="ghost" size="sm" onClick={() => setZoom(Math.min(0.8, zoom + 0.05))} title="Zoom In">
              <ZoomIn className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setZoom(0.3)} title="Fit to View" className="text-xs px-2">
              Fit
            </Button>
          </div>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar - Tools */}
        <div className="w-72 bg-white border-r p-4 overflow-y-auto">
          {/* Zone Selector */}
          <div className="mb-6">
            <Label className="text-sm font-medium text-gray-700 mb-2 block">Editing Zone</Label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant={state.activeZone === "header" ? "default" : "outline"}
                onClick={() => setState((prev) => ({ ...prev, activeZone: "header", selectedElement: null }))}
                className="w-full"
              >
                Header
              </Button>
              <Button
                variant={state.activeZone === "footer" ? "default" : "outline"}
                onClick={() => setState((prev) => ({ ...prev, activeZone: "footer", selectedElement: null }))}
                className="w-full"
              >
                Footer
              </Button>
            </div>
            <p className="text-xs text-gray-500 mt-2">
              {state.activeZone === "header" ? "297 × 32 mm (3508 × 378 px)" : "297 × 18 mm (3508 × 213 px)"}
            </p>
          </div>

          {/* Background Color */}
          <div className="mb-6">
            <Label className="text-sm font-medium text-gray-700 mb-2 block">Background Color</Label>
            <div className="flex gap-2 mb-2">
              <Input
                type="color"
                value={currentBgColor}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    [prev.activeZone === "header" ? "headerBgColor" : "footerBgColor"]: e.target.value,
                  }))
                }
                className="w-12 h-10 p-1 cursor-pointer"
              />
              <Input
                type="text"
                value={currentBgColor}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    [prev.activeZone === "header" ? "headerBgColor" : "footerBgColor"]: e.target.value,
                  }))
                }
                className="flex-1"
              />
            </div>
            {/* Color presets */}
            <div className="flex flex-wrap gap-1">
              {["#ffffff", "#000000", "#1e3a5f", "#0d47a1", "#004d40", "#b71c1c", "#4a148c", "#f5f5f5", "#e0e0e0", "#ffc107", "#ff5722", "#8bc34a"].map((color) => (
                <button
                  key={color}
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      [prev.activeZone === "header" ? "headerBgColor" : "footerBgColor"]: color,
                    }))
                  }
                  className={`w-6 h-6 rounded border-2 transition-all ${currentBgColor === color ? "border-blue-500 scale-110" : "border-gray-300 hover:border-gray-400"}`}
                  style={{ backgroundColor: color }}
                  title={color}
                />
              ))}
            </div>
          </div>

          {/* Add Image */}
          <div className="mb-6">
            <Label className="text-sm font-medium text-gray-700 mb-2 block">Add Image</Label>
            <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/svg+xml,image/webp" onChange={handleFileUpload} className="hidden" />
            <Button variant="outline" className="w-full" onClick={() => fileInputRef.current?.click()}>
              <ImageIcon className="w-4 h-4 mr-2" />
              Upload Image
            </Button>
            <p className="text-xs text-gray-500 mt-1">JPG, PNG, SVG, WebP</p>
          </div>

          {/* Add Text */}
          <div className="mb-6">
            <Label className="text-sm font-medium text-gray-700 mb-2 block">Add Text</Label>
            <Input
              type="text"
              placeholder="Enter text..."
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addText()}
              className="mb-2"
            />
            <div className="grid grid-cols-2 gap-2 mb-2">
              <div>
                <Label className="text-xs text-gray-500">Size (px)</Label>
                <Input type="number" value={selectedFontSize} onChange={(e) => setSelectedFontSize(Number(e.target.value))} min={24} max={300} />
              </div>
              <div>
                <Label className="text-xs text-gray-500">Color</Label>
                <Input type="color" value={selectedTextColor} onChange={(e) => setSelectedTextColor(e.target.value)} className="w-full h-9 p-1" />
              </div>
            </div>
            <select
              value={selectedFontFamily}
              onChange={(e) => setSelectedFontFamily(e.target.value)}
              className="w-full p-2 border rounded-md mb-2 text-sm bg-white"
            >
              <option value="Inter">Inter (Modern)</option>
              <option value="Arial">Arial (Clean)</option>
              <option value="Georgia">Georgia (Classic)</option>
              <option value="Times New Roman">Times New Roman (Formal)</option>
              <option value="Verdana">Verdana (Readable)</option>
              <option value="Trebuchet MS">Trebuchet MS (Friendly)</option>
              <option value="Impact">Impact (Bold)</option>
              <option value="Courier New">Courier New (Mono)</option>
            </select>
            <Button onClick={addText} className="w-full" disabled={!textInput.trim()}>
              <Type className="w-4 h-4 mr-2" />
              Add Text
            </Button>
            <p className="text-xs text-gray-400 mt-1">Press Enter to add quickly</p>
          </div>

          {/* Selected Element Controls */}
          {selectedEl && (
            <div className="mb-6 p-3 bg-blue-50 rounded-lg border border-blue-100">
              <Label className="text-sm font-medium text-blue-900 mb-3 block">Selected: {selectedEl.type === "image" ? "Image" : "Text"}</Label>

              {/* Position Controls */}
              <div className="grid grid-cols-2 gap-2 mb-3">
                <div>
                  <Label className="text-xs text-gray-600">X Position</Label>
                  <Input
                    type="number"
                    value={Math.round(selectedEl.x)}
                    onChange={(e) => updateElement(selectedEl.id, { x: Number(e.target.value) })}
                    className="h-8 text-sm"
                  />
                </div>
                <div>
                  <Label className="text-xs text-gray-600">Y Position</Label>
                  <Input
                    type="number"
                    value={Math.round(selectedEl.y)}
                    onChange={(e) => updateElement(selectedEl.id, { y: Number(e.target.value) })}
                    className="h-8 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 mb-3">
                <div>
                  <Label className="text-xs text-gray-600">Width</Label>
                  <Input
                    type="number"
                    value={Math.round(selectedEl.width)}
                    onChange={(e) => updateElement(selectedEl.id, { width: Number(e.target.value) })}
                    className="h-8 text-sm"
                  />
                </div>
                <div>
                  <Label className="text-xs text-gray-600">Height</Label>
                  <Input
                    type="number"
                    value={Math.round(selectedEl.height)}
                    onChange={(e) => updateElement(selectedEl.id, { height: Number(e.target.value) })}
                    className="h-8 text-sm"
                  />
                </div>
              </div>

              {/* Rotation */}
              <div className="mb-3">
                <Label className="text-xs text-gray-600">Rotation: {selectedEl.rotation}°</Label>
                <Slider
                  value={[selectedEl.rotation]}
                  onValueChange={([v]) => updateElement(selectedEl.id, { rotation: v })}
                  min={-180}
                  max={180}
                  step={1}
                  className="mt-1"
                />
              </div>

              {/* Image-specific controls */}
              {selectedEl.type === "image" && (
                <div className="flex gap-1 mb-3">
                  <Button size="sm" variant="outline" onClick={fitToZone} className="flex-1" title="Fit to Zone (maintain ratio)">
                    <Maximize className="w-4 h-4 mr-1" />
                    Fit
                  </Button>
                  <Button size="sm" variant="outline" onClick={stretchToFill} className="flex-1" title="Stretch to fill entire zone">
                    Fill Zone
                  </Button>
                </div>
              )}

              {/* Text-specific controls */}
              {selectedEl.type === "text" && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => startTextEdit(selectedEl)}
                    className="w-full mb-3 bg-yellow-50 border-yellow-300 hover:bg-yellow-100"
                  >
                    <Type className="w-4 h-4 mr-2" />
                    Edit Text Content
                  </Button>

                  {/* Font Family Selector */}
                  <div className="mb-3">
                    <Label className="text-xs text-gray-600">Font Family</Label>
                    <select
                      value={selectedEl.fontFamily || "Inter"}
                      onChange={(e) => updateElement(selectedEl.id, { fontFamily: e.target.value })}
                      className="w-full p-2 border rounded-md text-sm bg-white h-9"
                    >
                      <option value="Inter">Inter (Modern)</option>
                      <option value="Arial">Arial (Clean)</option>
                      <option value="Georgia">Georgia (Classic)</option>
                      <option value="Times New Roman">Times New Roman (Formal)</option>
                      <option value="Verdana">Verdana (Readable)</option>
                      <option value="Trebuchet MS">Trebuchet MS (Friendly)</option>
                      <option value="Impact">Impact (Bold)</option>
                      <option value="Courier New">Courier New (Mono)</option>
                    </select>
                  </div>

                  {/* Font Size with linked slider and input */}
                  <div className="mb-3">
                    <Label className="text-xs text-gray-600">Font Size: {selectedEl.fontSize || 72}px</Label>
                    <div className="flex items-center gap-2">
                      <Slider
                        value={[selectedEl.fontSize || 72]}
                        onValueChange={(value) => updateElement(selectedEl.id, { fontSize: value[0] })}
                        min={24}
                        max={300}
                        step={1}
                        className="flex-1"
                      />
                      <Input
                        type="number"
                        value={selectedEl.fontSize || 72}
                        onChange={(e) => updateElement(selectedEl.id, { fontSize: Math.max(24, Math.min(300, Number(e.target.value))) })}
                        className="w-16 h-8 text-sm text-center"
                        min={24}
                        max={300}
                      />
                    </div>
                  </div>

                  {/* Text Color */}
                  <div className="mb-3">
                    <Label className="text-xs text-gray-600">Text Color</Label>
                    <div className="flex gap-2">
                      <Input
                        type="color"
                        value={selectedEl.color || "#000000"}
                        onChange={(e) => updateElement(selectedEl.id, { color: e.target.value })}
                        className="w-12 h-8 p-1"
                      />
                      <Input
                        type="text"
                        value={selectedEl.color || "#000000"}
                        onChange={(e) => updateElement(selectedEl.id, { color: e.target.value })}
                        className="flex-1 h-8 text-sm"
                        placeholder="#000000"
                      />
                    </div>
                  </div>

                  {/* Text Alignment */}
                  <div className="flex gap-1 mb-3">
                    <Button size="sm" variant={selectedEl.textAlign === "left" ? "default" : "outline"} onClick={() => setTextAlignment("left")} className="flex-1">
                      <AlignLeft className="w-4 h-4" />
                    </Button>
                    <Button size="sm" variant={selectedEl.textAlign === "center" ? "default" : "outline"} onClick={() => setTextAlignment("center")} className="flex-1">
                      <AlignCenter className="w-4 h-4" />
                    </Button>
                    <Button size="sm" variant={selectedEl.textAlign === "right" ? "default" : "outline"} onClick={() => setTextAlignment("right")} className="flex-1">
                      <AlignRight className="w-4 h-4" />
                    </Button>
                  </div>
                </>
              )}

              {/* Alignment Buttons */}
              <div className="flex gap-1 mb-3">
                <Button size="sm" variant="outline" onClick={() => centerElement("horizontal")} className="flex-1" title="Center Horizontally">
                  <AlignCenter className="w-4 h-4" />
                </Button>
                <Button size="sm" variant="outline" onClick={() => centerElement("vertical")} className="flex-1" title="Center Vertically">
                  <AlignCenter className="w-4 h-4 rotate-90" />
                </Button>
                <Button size="sm" variant="outline" onClick={() => centerElement("both")} className="flex-1" title="Center Both">
                  <AlignCenter className="w-4 h-4" />
                  <span className="text-xs ml-1">All</span>
                </Button>
              </div>

              {/* Layer Controls */}
              <div className="flex gap-1 mb-3">
                <Button size="sm" variant="outline" onClick={() => moveLayer("up")} className="flex-1">
                  <ChevronUp className="w-4 h-4 mr-1" />
                  Up
                </Button>
                <Button size="sm" variant="outline" onClick={() => moveLayer("down")} className="flex-1">
                  <ChevronDown className="w-4 h-4 mr-1" />
                  Down
                </Button>
              </div>

              {/* Actions */}
              <div className="flex gap-1">
                <Button size="sm" variant="outline" onClick={duplicateSelected} className="flex-1">
                  <Copy className="w-4 h-4 mr-1" />
                  Copy
                </Button>
                <Button size="sm" variant="outline" onClick={() => updateElement(selectedEl.id, { rotation: 0 })} className="flex-1">
                  <RotateCcw className="w-4 h-4 mr-1" />
                  Reset
                </Button>
                <Button size="sm" variant="destructive" onClick={deleteSelected}>
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}

          {/* Elements List */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-2">
              <Label className="text-sm font-medium text-gray-700">
                <Layers className="w-4 h-4 inline mr-1" />
                Layers ({currentElements.length})
              </Label>
              {currentElements.length > 0 && (
                <Button size="sm" variant="ghost" onClick={clearCurrentZone} className="h-6 text-xs text-red-600 hover:text-red-700 hover:bg-red-50">
                  Clear All
                </Button>
              )}
            </div>
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {currentElements.length === 0 && <p className="text-xs text-gray-400 italic">No elements yet</p>}
              {[...currentElements].reverse().map((el) => (
                <div
                  key={el.id}
                  onClick={() => setState((prev) => ({ ...prev, selectedElement: el.id }))}
                  className={`p-2 rounded cursor-pointer text-sm flex items-center gap-2 ${
                    el.id === state.selectedElement ? "bg-blue-100 text-blue-800" : "bg-gray-50 hover:bg-gray-100"
                  }`}
                >
                  {el.type === "image" ? <ImageIcon className="w-4 h-4" /> : <Type className="w-4 h-4" />}
                  <span className="truncate flex-1">{el.type === "text" ? (el.content as string) : "Image"}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Export Buttons */}
          <div className="space-y-2 pt-4 border-t">
            <p className="text-xs text-gray-500 mb-2 flex items-center gap-1">
              <Info className="w-3 h-3" />
              Exports at 300 DPI for print
            </p>
            <Button onClick={() => exportZone("header")} className="w-full bg-green-600 hover:bg-green-700" disabled={state.headerElements.length === 0 && state.headerBgColor === "#ffffff"}>
              <Download className="w-4 h-4 mr-2" />
              Export Header
            </Button>
            <p className="text-xs text-gray-400 text-center">3508 × 378 px (297 × 32 mm)</p>
            <Button onClick={() => exportZone("footer")} className="w-full bg-green-600 hover:bg-green-700" disabled={state.footerElements.length === 0 && state.footerBgColor === "#ffffff"}>
              <Download className="w-4 h-4 mr-2" />
              Export Footer
            </Button>
            <p className="text-xs text-gray-400 text-center">3508 × 213 px (297 × 18 mm)</p>
          </div>
        </div>

        {/* Main Canvas Area */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 bg-gray-100">
          <div className="flex flex-col items-center gap-4 min-h-full">
            {/* Edit Canvas */}
            <div className="bg-white rounded-lg shadow-lg p-4 max-w-full">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-medium text-gray-700">
                  Editing: {state.activeZone === "header" ? "Header" : "Footer"}
                </h2>
                <span className="text-xs text-gray-500">
                  {state.activeZone === "header" ? "3508 × 378 px" : "3508 × 213 px"}
                </span>
              </div>
              <div
                className="border-2 border-blue-400 rounded overflow-auto relative"
                style={{ maxWidth: "100%", maxHeight: "25vh" }}
              >
                <div style={{ width: PAGE_WIDTH_PX * zoom, height: zoneHeight * zoom, position: "relative" }}>
                  <canvas
                    ref={state.activeZone === "header" ? headerCanvasRef : footerCanvasRef}
                    width={PAGE_WIDTH_PX}
                    height={zoneHeight}
                    style={{
                      width: PAGE_WIDTH_PX * zoom,
                      height: zoneHeight * zoom,
                      cursor: editingTextId ? "text" : isDragging ? "grabbing" : isResizing ? "nwse-resize" : "default",
                      display: "block",
                    }}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onDoubleClick={handleDoubleClick}
                  />

                  {/* Inline Text Editing Overlay */}
                  {editingTextId && (() => {
                    const editingEl = currentElements.find((el) => el.id === editingTextId)
                    if (!editingEl) return null
                    return (
                      <div
                        className="absolute border-2 border-blue-500 bg-white/90"
                        style={{
                          left: editingEl.x * zoom,
                          top: editingEl.y * zoom,
                          width: editingEl.width * zoom + 2,
                          minHeight: editingEl.height * zoom,
                        }}
                      >
                        <textarea
                          ref={textInputRef}
                          value={editingTextValue}
                          onChange={(e) => setEditingTextValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") {
                              cancelTextEdit()
                            } else if (e.key === "Enter" && !e.shiftKey) {
                              // Allow Shift+Enter for new lines
                            }
                          }}
                          onBlur={finishTextEdit}
                          className="w-full h-full resize-none border-none outline-none p-2"
                          style={{
                            fontSize: (editingEl.fontSize || 72) * zoom,
                            fontFamily: editingEl.fontFamily || "Inter",
                            color: editingEl.color || "#000000",
                            textAlign: editingEl.textAlign || "center",
                            minHeight: editingEl.height * zoom,
                            lineHeight: 1.3,
                            background: "transparent",
                          }}
                          placeholder="Type your text..."
                        />
                        <div className="absolute -top-8 left-0 flex gap-1">
                          <button
                            onClick={(e) => { e.preventDefault(); finishTextEdit() }}
                            className="bg-green-500 text-white px-2 py-1 rounded text-xs flex items-center gap-1 hover:bg-green-600"
                          >
                            <Check className="w-3 h-3" /> Done
                          </button>
                          <button
                            onClick={(e) => { e.preventDefault(); cancelTextEdit() }}
                            className="bg-gray-500 text-white px-2 py-1 rounded text-xs flex items-center gap-1 hover:bg-gray-600"
                          >
                            <X className="w-3 h-3" /> Cancel
                          </button>
                        </div>
                      </div>
                    )
                  })()}
                </div>
              </div>
              <p className="text-xs text-gray-400 mt-2 text-center">
                Click to select • Double-click text to edit • Drag to move • Drag images past the frame to crop • Backspace to delete
              </p>
            </div>

            {/* Full Page Preview - Fixed size to fit on screen like print preview */}
            <div className="bg-white rounded-lg shadow-lg p-4 flex flex-col items-center w-full max-w-4xl">
              <div className="flex items-center justify-between mb-3 w-full">
                <h2 className="text-sm font-medium text-gray-700">Full Page Preview</h2>
                <span className="text-xs text-gray-500">A4 Landscape (297 × 210 mm)</span>
              </div>
              {/* Container sized to show full A4 page - using calc to fit available height */}
              <div 
                className="border rounded shadow-md bg-white"
                style={{ 
                  /* Preview width responsive but capped, height maintains A4 landscape ratio */
                  width: "min(100%, 750px)",
                  aspectRatio: `${PAGE_WIDTH_PX} / ${PAGE_HEIGHT_PX}`,
                }}
              >
                <canvas
                  ref={previewCanvasRef}
                  width={PAGE_WIDTH_PX}
                  height={PAGE_HEIGHT_PX}
                  style={{
                    width: "100%",
                    height: "100%",
                    display: "block",
                  }}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect()
                    const scaleY = PAGE_HEIGHT_PX / rect.height
                    const y = (e.clientY - rect.top) * scaleY
                    if (y < HEADER_HEIGHT_PX) {
                      setState((prev) => ({ ...prev, activeZone: "header", selectedElement: null }))
                    } else if (y > PAGE_HEIGHT_PX - FOOTER_HEIGHT_PX) {
                      setState((prev) => ({ ...prev, activeZone: "footer", selectedElement: null }))
                    }
                  }}
                  className="cursor-pointer"
                />
              </div>
              <p className="text-xs text-gray-400 mt-2 text-center">Click header or footer area to switch editing zone</p>
            </div>
          </div>
        </div>

        {/* Right Sidebar - Help (Collapsible) */}
        <div className={`bg-white border-l overflow-y-auto transition-all duration-300 ${showGuide ? "w-64 p-4" : "w-10 p-2"}`}>
          <button
            onClick={() => setShowGuide(!showGuide)}
            className="w-full flex items-center justify-between mb-2 hover:bg-gray-100 rounded p-1"
            title={showGuide ? "Collapse guide" : "Expand guide"}
          >
            {showGuide ? (
              <>
                <span className="font-medium text-gray-900 text-sm">Quick Guide</span>
                <ChevronRight className="w-4 h-4 text-gray-500" />
              </>
            ) : (
              <Info className="w-5 h-5 text-gray-500 mx-auto" />
            )}
          </button>

          {showGuide && (
            <div className="space-y-4 text-sm text-gray-600">
              <div>
                <h4 className="font-medium text-gray-800 mb-1">Dimensions</h4>
                <ul className="text-xs space-y-1">
                  <li>• Page: 297 × 210 mm</li>
                  <li>• Header: 297 × 32 mm</li>
                  <li>• Footer: 297 × 18 mm</li>
                  <li>• Margins: 12 mm</li>
                </ul>
              </div>

              <div>
                <h4 className="font-medium text-gray-800 mb-1">Export Sizes (300 DPI)</h4>
                <ul className="text-xs space-y-1">
                  <li>• Header: 3508 × 378 px</li>
                  <li>• Footer: 3508 × 213 px</li>
                </ul>
              </div>

              <div>
                <h4 className="font-medium text-gray-800 mb-1">Keyboard Shortcuts</h4>
                <ul className="text-xs space-y-1">
                  <li>• <kbd className="px-1 bg-gray-100 rounded">Backspace</kbd> Delete</li>
                  <li>• <kbd className="px-1 bg-gray-100 rounded">Ctrl+D</kbd> Duplicate</li>
                  <li>• <kbd className="px-1 bg-gray-100 rounded">Esc</kbd> Deselect</li>
                  <li>• <kbd className="px-1 bg-gray-100 rounded">Arrow Keys</kbd> Nudge</li>
                  <li>• <kbd className="px-1 bg-gray-100 rounded">Shift+Arrows</kbd> Big nudge</li>
                </ul>
              </div>

              <div>
                <h4 className="font-medium text-gray-800 mb-1">Tips</h4>
                <ul className="text-xs space-y-1">
                  <li>• Images preserve aspect ratio by default</li>
                  <li>• Hold <kbd className="px-1 bg-gray-100 rounded">Shift</kbd> to free resize</li>
                  <li>• Double-click text to edit inline</li>
                  <li>• Use <kbd className="px-1 bg-gray-100 rounded">Shift+Enter</kbd> for new lines</li>
                  <li>• Blue guides show center & margins</li>
                  <li>• Elements snap to center line</li>
                </ul>
              </div>

              <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
                <h4 className="font-medium text-blue-900 mb-1">File Formats</h4>
                <p className="text-xs text-blue-700">Supports JPG, PNG, SVG, and WebP images. Exports as high-quality JPEG at 300 DPI.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
