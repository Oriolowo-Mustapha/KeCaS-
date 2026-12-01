using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace kecas.infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class _008_VehicleCategoryFaresAndNullableTripRoute : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_trips_routes_route_id",
                table: "trips");

            migrationBuilder.DropCheckConstraint(
                name: "ck_fares_scope",
                table: "fares");

            migrationBuilder.AlterColumn<Guid>(
                name: "route_id",
                table: "trips",
                type: "uuid",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uuid");

            migrationBuilder.AddColumn<DateTime>(
                name: "boarding_deadline_utc",
                table: "bookings",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_fares_category_published",
                table: "fares",
                column: "category",
                unique: true,
                filter: "\"status\" = 'PUBLISHED' AND \"route_id\" IS NULL AND \"from_zone_id\" IS NULL AND \"to_zone_id\" IS NULL");

            migrationBuilder.AddCheckConstraint(
                name: "ck_fares_scope",
                table: "fares",
                sql: "(route_id IS NOT NULL AND category IS NULL AND from_zone_id IS NULL AND to_zone_id IS NULL) OR (route_id IS NULL AND from_zone_id IS NOT NULL AND to_zone_id IS NOT NULL AND category IS NOT NULL) OR (route_id IS NULL AND from_zone_id IS NULL AND to_zone_id IS NULL AND category IS NOT NULL)");

            migrationBuilder.AddForeignKey(
                name: "fk_trips_routes_route_id",
                table: "trips",
                column: "route_id",
                principalTable: "routes",
                principalColumn: "id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_trips_routes_route_id",
                table: "trips");

            migrationBuilder.DropIndex(
                name: "ix_fares_category_published",
                table: "fares");

            migrationBuilder.DropCheckConstraint(
                name: "ck_fares_scope",
                table: "fares");

            migrationBuilder.DropColumn(
                name: "boarding_deadline_utc",
                table: "bookings");

            migrationBuilder.AlterColumn<Guid>(
                name: "route_id",
                table: "trips",
                type: "uuid",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"),
                oldClrType: typeof(Guid),
                oldType: "uuid",
                oldNullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_fares_scope",
                table: "fares",
                sql: "(route_id IS NOT NULL AND category IS NULL AND from_zone_id IS NULL AND to_zone_id IS NULL) OR (route_id IS NULL AND from_zone_id IS NOT NULL AND to_zone_id IS NOT NULL AND category IS NOT NULL)");

            migrationBuilder.AddForeignKey(
                name: "fk_trips_routes_route_id",
                table: "trips",
                column: "route_id",
                principalTable: "routes",
                principalColumn: "id",
                onDelete: ReferentialAction.Cascade);
        }
    }
}
