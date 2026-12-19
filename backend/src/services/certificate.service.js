const PDFDocument = require("pdfkit");
const crypto = require("node:crypto");

const { uploadAuthenticatedFile } = require("../utils/uploadToCloudinary.js");

// Generate a unique certificate ID
const generateCertificateId = () => {
    return `CC-${crypto.randomUUID().toUpperCase()}`;
};

// Generate certificate PDF and upload to Cloudinary
const generateCertificatePDF = async ({
    traineeName,
    courseName,
    certificateId,
    issuedAt,
}) => {
    return new Promise((resolve, reject) => {
        try {
            const doc = new PDFDocument({
                size: "A4",
                layout: "landscape",
                margin: 40,
            });

            const chunks = [];

            doc.on("data", (chunk) => {
                chunks.push(chunk);
            });

            doc.on("end", async () => {
                try {
                    const pdfBuffer = Buffer.concat(chunks);

                    const uploadResult = await uploadAuthenticatedFile(
                        pdfBuffer,
                        `${certificateId}.pdf`,
                        "application/pdf",
                        certificateId,
                        "capacity-connect/certificates"
                    );

                    resolve({
                        certificateUrl: uploadResult.secure_url,
                        publicId: uploadResult.public_id,
                    });
                } catch (error) {
                    reject(error);
                }
            });

            doc.on("error", reject);

            // Certificate border
            doc
                .lineWidth(5)
                .strokeColor("#17365D")
                .rect(25, 25, 792, 545)
                .stroke();

            doc
                .lineWidth(1)
                .strokeColor("#0D9488")
                .rect(35, 35, 772, 525)
                .stroke();

            // Heading
            doc
                .fillColor("#17365D")
                .fontSize(34)
                .font("Helvetica-Bold")
                .text("CERTIFICATE OF COMPLETION", 60, 115, {
                    align: "center",
                });

            doc
                .fillColor("#555555")
                .fontSize(16)
                .font("Helvetica")
                .text("This certificate is proudly presented to", 60, 200, {
                    align: "center",
                });

            // Trainee name
            doc
                .fillColor("#0D9488")
                .fontSize(30)
                .font("Helvetica-Bold")
                .text(traineeName, 60, 245, {
                    align: "center",
                });

            doc
                .fillColor("#555555")
                .fontSize(16)
                .font("Helvetica")
                .text("For successfully completing the course", 60, 305, {
                    align: "center",
                });

            // Course name
            doc
                .fillColor("#17365D")
                .fontSize(23)
                .font("Helvetica-Bold")
                .text(courseName, 60, 345, {
                    align: "center",
                    width: 712,
                });

            // Certificate details
            doc
                .fillColor("#333333")
                .fontSize(12)
                .font("Helvetica")
                .text(
                    `Certificate ID: ${certificateId}`,
                    60,
                    445,
                    { align: "center" }
                );

            doc.text(
                `Issued on: ${new Date(issuedAt).toLocaleDateString("en-IN")}`,
                60,
                465,
                { align: "center" }
            );

            doc.end();

        } catch (error) {
            reject(error);
        }
    });
};

module.exports = {
    generateCertificateId,
    generateCertificatePDF,
};
