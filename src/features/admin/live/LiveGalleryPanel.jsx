import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import Button from '../../../components/Button';
import FormField from '../../../components/FormField';
import {
  attachAdminProductImage,
  removeAdminProductImage,
  reorderAdminProductImages,
  setPrimaryAdminProductImage,
  uploadAdminProductImage,
} from '../../../api/adminCatalog';
import { Alert, Badge, Panel } from '../shared';
import { AdminErrorAlert } from './LiveShared';
import { useLiveAdmin } from './liveAdminContext';

export default function LiveGalleryPanel({ product, onUpdated, onReloadProduct }) {
  const { notify } = useLiveAdmin();
  const [altText, setAltText] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [pendingUpload, setPendingUpload] = useState(null);

  const revisions = {
    expectedVersion: product.version,
    expectedTaxonomyVersion: product.taxonomyVersion,
  };

  const images = [...(product.images || [])].sort((a, b) => a.displayOrder - b.displayOrder);

  const resetMutations = () => {
    uploadMutation.reset();
    attachMutation.reset();
    primaryMutation.reset();
    reorderMutation.reset();
    removeMutation.reset();
    setUploadError('');
  };

  const isArchived = product.status === 'ARCHIVED';
  const isPublished = product.status === 'PUBLISHED';

  const attachMutation = useMutation({
    mutationFn: ({ imageId, text }) =>
      attachAdminProductImage(product.id, {
        expectedVersion: product.version,
        expectedTaxonomyVersion: product.taxonomyVersion,
        imageId,
        altText: text,
      }),
    onSuccess: () => {
      setPendingUpload(null);
      setAltText('');
      setUploadError('');
      notify('Đã tải lên và gắn ảnh vào sản phẩm.');
      onUpdated();
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async ({ file, text }) => {
      const uploaded = await uploadAdminProductImage(file);
      return {
        imageId: uploaded.imageId,
        imageUrl: uploaded.imageUrl,
        text,
      };
    },
    onSuccess: (uploaded) => {
      setPendingUpload(uploaded);
      attachMutation.mutate(uploaded);
    },
  });

  const primaryMutation = useMutation({
    mutationFn: (imageId) =>
      setPrimaryAdminProductImage(product.id, { ...revisions, imageId }),
    onSuccess: () => {
      notify('Đã đặt ảnh chính.');
      onUpdated();
    },
  });

  const reorderMutation = useMutation({
    mutationFn: (imageIds) =>
      reorderAdminProductImages(product.id, { ...revisions, imageIds }),
    onSuccess: () => {
      notify('Đã cập nhật thứ tự ảnh.');
      onUpdated();
    },
  });

  const removeMutation = useMutation({
    mutationFn: (img) => {
      const other = images.find((i) => i.id !== img.id);
      return removeAdminProductImage(product.id, img.id, {
        ...revisions,
        ...(img.isPrimary && other ? { replacementImageId: other.id } : {}),
      });
    },
    onSuccess: () => {
      notify('Đã gỡ ảnh khỏi sản phẩm.');
      onUpdated();
    },
  });

  const move = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= images.length) return;
    resetMutations();
    const next = [...images];
    [next[index], next[target]] = [next[target], next[index]];
    reorderMutation.mutate(next.map((i) => i.id));
  };

  const reloadAndReset = () => {
    resetMutations();
    onReloadProduct();
  };

  const isUploadingOrAttaching = uploadMutation.isPending || attachMutation.isPending;
  const isGalleryBusy =
    isUploadingOrAttaching ||
    primaryMutation.isPending ||
    reorderMutation.isPending ||
    removeMutation.isPending;
  const atImageLimit = images.length >= 10;

  const activeError =
    uploadError ||
    uploadMutation.error ||
    attachMutation.error ||
    primaryMutation.error ||
    reorderMutation.error ||
    removeMutation.error;

  return (
    <Panel title="Hình ảnh sản phẩm" description="JPG, PNG, WebP (tối đa 10 ảnh, ≤ 10 MiB/ảnh)">
      <div className="admin-form" style={{ marginBottom: 16 }}>
        {isArchived && (
          <Alert>
            Sản phẩm đang ở trạng thái <strong>Đã lưu trữ</strong>. Khôi phục sản phẩm trước khi thay đổi thư viện ảnh.
          </Alert>
        )}
        <FormField
          label="Mô tả ảnh (altText)"
          placeholder={`Mặc định theo tên tệp hoặc "${product.name}"`}
          value={altText}
          disabled={isGalleryBusy || isArchived}
          onChange={(e) => setAltText(e.target.value)}
        />
        <label className="admin-upload">
          {uploadMutation.isPending
            ? 'Đang tải ảnh lên…'
            : attachMutation.isPending
              ? 'Đang gắn ảnh vào sản phẩm…'
              : atImageLimit
                ? 'Đã đạt tối đa 10 ảnh'
                : 'Chọn ảnh để tải lên và gắn'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={isGalleryBusy || isArchived || atImageLimit}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              resetMutations();
              if (isArchived) {
                setUploadError('Không thể tải ảnh cho sản phẩm đã lưu trữ.');
                return;
              }
              if (images.length >= 10) {
                setUploadError('Mỗi sản phẩm tối đa 10 ảnh. Hãy gỡ bớt ảnh trước khi thêm.');
                return;
              }
              if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
                setUploadError('Chỉ hỗ trợ định dạng ảnh JPG, PNG hoặc WebP.');
                return;
              }
              if (file.size <= 0 || file.size > 10 * 1024 * 1024) {
                setUploadError('Kích thước ảnh phải từ 1 byte đến tối đa 10 MiB.');
                return;
              }
              setPendingUpload(null);
              const text = altText.trim() || file.name.replace(/\.[^.]+$/, '').trim() || product.name;
              uploadMutation.mutate({ file, text });
            }}
          />
        </label>

        {pendingUpload && !isGalleryBusy && !isArchived && (
          <Alert>
            <div>
              <strong>Ảnh đã tải lên ({pendingUpload.imageId}) nhưng chưa được gắn vào sản phẩm.</strong>
              <p style={{ margin: '4px 0' }}>
                Bạn có thể gắn lại trực tiếp với phiên bản hiện tại (v{product.version}) mà không cần tải tệp lên lại.
              </p>
              <div className="admin-actions" style={{ marginTop: 8 }}>
                <Button
                  type="button"
                  size="compact"
                  disabled={atImageLimit}
                  onClick={() => {
                    attachMutation.reset();
                    attachMutation.mutate({
                      ...pendingUpload,
                      text: altText.trim() || pendingUpload.text,
                    });
                  }}
                >
                  Gắn lại ảnh đã tải lên
                </Button>
                <Button
                  type="button"
                  size="compact"
                  emphasis="outline"
                  onClick={() => {
                    attachMutation.reset();
                    setPendingUpload(null);
                  }}
                >
                  Hủy ảnh chờ gắn
                </Button>
              </div>
            </div>
          </Alert>
        )}
      </div>

      {activeError && <AdminErrorAlert error={activeError} onReload={reloadAndReset} />}

      {images.length === 0 ? (
        <p>Chưa có ảnh nào gắn với sản phẩm.</p>
      ) : (
        <div className="admin-gallery">
          {images.map((img, index) => (
            <div key={img.id}>
              <img src={img.url} alt={img.altText} />
              <small>{img.altText || `Ảnh ${index + 1}`}</small>
              {img.isPrimary ? (
                <Badge tone="brand">Ảnh chính</Badge>
              ) : (
                <button
                  type="button"
                  className="admin-text-link"
                  disabled={isGalleryBusy || isArchived}
                  onClick={() => {
                    resetMutations();
                    primaryMutation.mutate(img.id);
                  }}
                >
                  Đặt làm ảnh chính
                </button>
              )}
              <div className="admin-actions">
                <button
                  type="button"
                  disabled={index === 0 || isGalleryBusy || isArchived}
                  onClick={() => move(index, -1)}
                >
                  Đưa lên
                </button>
                <button
                  type="button"
                  disabled={index === images.length - 1 || isGalleryBusy || isArchived}
                  onClick={() => move(index, 1)}
                >
                  Đưa xuống
                </button>
                <button
                  type="button"
                  disabled={isGalleryBusy || isArchived || (isPublished && images.length <= 1)}
                  title={
                    isPublished && images.length <= 1
                      ? 'Sản phẩm đang bán phải giữ lại ít nhất 1 ảnh.'
                      : undefined
                  }
                  onClick={() => {
                    resetMutations();
                    removeMutation.mutate(img);
                  }}
                >
                  Gỡ ảnh
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}
