import { jsPDF } from 'jspdf'

/**
 * Compiles multiple image blobs into a single PDF blob.
 * Each image is placed on its own page, scaled to fit.
 */
export async function imagesToPdf(imageBlobs: Blob[]): Promise<Blob> {
  // Use 'p' (portrait), 'mm' (millimeters), 'a4' (standard page size)
  const pdf = new jsPDF('p', 'mm', 'a4')
  const pdfWidth = pdf.internal.pageSize.getWidth()
  const pdfHeight = pdf.internal.pageSize.getHeight()

  for (let i = 0; i < imageBlobs.length; i++) {
    const blob = imageBlobs[i]
    const imgData = await blobToDataURL(blob)
    
    if (i > 0) {
      pdf.addPage()
    }
    
    try {
      const imgProps = pdf.getImageProperties(imgData)
      const ratio = imgProps.width / imgProps.height
      
      let imgWidth = pdfWidth - 20 // 10mm margin each side
      let imgHeight = imgWidth / ratio
      
      if (imgHeight > (pdfHeight - 20)) {
        imgHeight = pdfHeight - 20
        imgWidth = imgHeight * ratio
      }
      
      const x = (pdfWidth - imgWidth) / 2
      const y = (pdfHeight - imgHeight) / 2
      
      pdf.addImage(imgData, 'JPEG', x, y, imgWidth, imgHeight)
    } catch (e) {
      console.error('Error adding image to PDF:', e)
      // If one image fails, we still want the others
    }
  }
  
  return new Blob([pdf.output('blob')], { type: 'application/pdf' })
}

function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}
