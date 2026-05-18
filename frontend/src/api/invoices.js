import client from './client.js';

export const getInvoice = (orderId) =>
  client.get(`/invoices/${orderId}`).then(r => r.data);

export const downloadInvoicePDF = async (orderId, invoiceNumber) => {
  const response = await client.get(`/invoices/${orderId}/download`, { responseType: 'blob' });
  const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  const filename = invoiceNumber
    ? `${invoiceNumber.replace(/\//g, '-')}.pdf`
    : `invoice-${orderId}.pdf`;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};
