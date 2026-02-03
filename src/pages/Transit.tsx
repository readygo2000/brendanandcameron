import { useState, useMemo, useEffect } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Train, Bus, Plus, Search, LayoutGrid, List } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useTransitStops, TransitStop } from "@/hooks/useTransitStops";
import { useTransitFavorites } from "@/hooks/useTransitFavorites";
import { useUserSettings } from "@/hooks/useUserSettings";
import { usePagination } from "@/hooks/usePagination";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { TransitGuideSection } from "@/components/transit/TransitGuideSection";
import { TransitStopCard } from "@/components/transit/TransitStopCard";
import { AddTransitStopDialog } from "@/components/transit/AddTransitStopDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export default function Transit() {
  const { loading: authLoading, isAdmin, session } = useAuth();
  const { stops, isLoading, createStop, updateStop, deleteStop } = useTransitStops();
  const { 
    isFavorite, 
    canAddMore, 
    toggleFavorite, 
    favoriteStopIds,
    maxFavorites 
  } = useTransitFavorites(session?.user?.id);
  const { settings, updateDeviceViewMode } = useUserSettings(session?.user?.id);

  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "bus" | "rail">("all");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingStop, setEditingStop] = useState<TransitStop | null>(null);
  const [deleteConfirmStop, setDeleteConfirmStop] = useState<TransitStop | null>(null);

  // Filter and sort stops
  const filteredStops = useMemo(() => {
    let result = [...stops];

    // Apply search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(stop =>
        stop.name.toLowerCase().includes(query) ||
        stop.route_id.toLowerCase().includes(query) ||
        stop.route_name?.toLowerCase().includes(query) ||
        stop.direction.toLowerCase().includes(query)
      );
    }

    // Apply type filter
    if (typeFilter !== "all") {
      result = result.filter(stop => stop.transit_type === typeFilter);
    }

    // Sort: favorites first, then by sort_order
    result.sort((a, b) => {
      const aFav = isFavorite(a.id);
      const bFav = isFavorite(b.id);
      if (aFav && !bFav) return -1;
      if (!aFav && bFav) return 1;
      return a.sort_order - b.sort_order;
    });

    return result;
  }, [stops, searchQuery, typeFilter, isFavorite]);

  // Pagination
  const pagination = usePagination(filteredStops, { initialPageSize: 10, pageSizeOptions: [5, 10, 20] });

  // Reset pagination when filters change
  useEffect(() => {
    pagination.goToFirstPage();
  }, [searchQuery, typeFilter]);

  const handleAddStop = async (stopData: Omit<TransitStop, 'id' | 'created_at' | 'updated_at' | 'sort_order'> & { default_for_new_users: boolean }) => {
    await createStop.mutateAsync(stopData);
    setIsAddDialogOpen(false);
  };

  const handleEditStop = async (stopData: Omit<TransitStop, 'id' | 'created_at' | 'updated_at' | 'sort_order'> & { default_for_new_users: boolean }) => {
    if (!editingStop) return;
    await updateStop.mutateAsync({ id: editingStop.id, ...stopData });
    setEditingStop(null);
  };

  const handleDeleteStop = async () => {
    if (!deleteConfirmStop) return;
    await deleteStop.mutateAsync(deleteConfirmStop.id);
    setDeleteConfirmStop(null);
  };

  const viewMode = settings.device_view_mode as "tile" | "list";

  if (authLoading || isLoading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-64">
          <div className="text-muted-foreground">Loading...</div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-3">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Train className="h-5 w-5 text-primary" />
            <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-foreground">
              Transit
            </h1>
            <Badge variant="outline" className="text-xs">
              {favoriteStopIds.length}/{maxFavorites}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center border rounded-md">
              <Button
                variant={viewMode === "tile" ? "default" : "ghost"}
                size="sm"
                className="h-8 px-2 rounded-r-none"
                onClick={() => updateDeviceViewMode("tile")}
              >
                <LayoutGrid className="h-4 w-4" />
              </Button>
              <Button
                variant={viewMode === "list" ? "default" : "ghost"}
                size="sm"
                className="h-8 px-2 rounded-l-none"
                onClick={() => updateDeviceViewMode("list")}
              >
                <List className="h-4 w-4" />
              </Button>
            </div>
            {isAdmin && (
              <Button size="sm" onClick={() => setIsAddDialogOpen(true)} className="h-8">
                <Plus className="h-4 w-4 mr-1" />
                Add Stop
              </Button>
            )}
          </div>
        </div>

        {/* Transit Guide Section */}
        <TransitGuideSection isAdmin={isAdmin} />

        {/* Search and Filters */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search stops..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
          <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as typeof typeFilter)}>
            <SelectTrigger className="w-full sm:w-[140px] h-9">
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="bus">
                <div className="flex items-center gap-2">
                  <Bus className="h-4 w-4" /> Bus
                </div>
              </SelectItem>
              <SelectItem value="rail">
                <div className="flex items-center gap-2">
                  <Train className="h-4 w-4" /> Rail
                </div>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Stops Grid/List */}
        {filteredStops.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-8 text-center">
              <Train className="h-10 w-10 text-muted-foreground mb-3" />
              {searchQuery || typeFilter !== "all" ? (
                <>
                  <h3 className="font-bold">No stops found</h3>
                  <p className="text-sm text-muted-foreground">Try adjusting your filters</p>
                </>
              ) : (
                <>
                  <h3 className="font-bold">No transit stops yet</h3>
                  <p className="text-sm text-muted-foreground">
                    {isAdmin ? "Add your first stop to get started" : "Check back later"}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className={viewMode === "tile" 
            ? "grid grid-cols-1 md:grid-cols-2 gap-3" 
            : "space-y-2"
          }>
            {pagination.paginatedItems.map((stop) => (
              <TransitStopCard
                key={stop.id}
                stop={stop}
                isFavorite={isFavorite(stop.id)}
                canAddFavorite={canAddMore}
                onToggleFavorite={() => toggleFavorite(stop.id)}
                isAdmin={isAdmin}
                onEdit={() => setEditingStop(stop)}
                onDelete={() => setDeleteConfirmStop(stop)}
              />
            ))}
          </div>
        )}

        {/* Pagination */}
        {filteredStops.length > 0 && (
          <PaginationControls
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            startIndex={pagination.startIndex}
            endIndex={pagination.endIndex}
            pageSize={pagination.pageSize}
            pageSizeOptions={pagination.pageSizeOptions}
            canGoNext={pagination.canGoNext}
            canGoPrev={pagination.canGoPrev}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            onNextPage={pagination.nextPage}
            onPrevPage={pagination.prevPage}
            onFirstPage={pagination.goToFirstPage}
            onLastPage={pagination.goToLastPage}
            compact
          />
        )}

        {/* Add/Edit Dialog */}
        <AddTransitStopDialog
          open={isAddDialogOpen || !!editingStop}
          onOpenChange={(open) => {
            if (!open) {
              setIsAddDialogOpen(false);
              setEditingStop(null);
            }
          }}
          onSubmit={editingStop ? handleEditStop : handleAddStop}
          editingStop={editingStop}
          isPending={createStop.isPending || updateStop.isPending}
        />

        {/* Delete Confirmation */}
        <AlertDialog open={!!deleteConfirmStop} onOpenChange={(open) => !open && setDeleteConfirmStop(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Transit Stop</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete "{deleteConfirmStop?.name}"? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleDeleteStop} className="bg-destructive text-destructive-foreground">
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AppLayout>
  );
}
